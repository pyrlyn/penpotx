import type { IrNode, IrPaint, IrTextRun } from "@penpotx/ir";
import { color } from "./color.ts";
import { brush } from "./paint.ts";
import type { Scope } from "./scope.ts";
import { element, number, px, string, type Element, type Property } from "./syntax.ts";
import { colorTokenOr, tokenOr } from "./tokens.ts";

type TextNode = Extract<IrNode, { kind: "text" }>;

/** The line height of most fonts, as a multiple of their size. Slint scales what the font has. */
const NATURAL_LINE_HEIGHT = 1.2;
const BOLD = 600;

/** The differences that `StyledText` cannot show within one text, by the name of the property. */
const WHOLE_TEXT = ["fontFamily", "fontSize", "lineHeight", "letterSpacing"] as const;
const PER_RUN = ["fontWeight", "fontStyle", "textDecoration", "fills"] as const;

const same = (runs: IrTextRun[], key: keyof IrTextRun): boolean =>
  runs.every((run) => JSON.stringify(run[key]) === JSON.stringify(runs[0]![key]));

/** The text as it shows. Slint has no property for the letter case. */
function shown({ text, textTransform }: IrTextRun): string {
  if (textTransform === "uppercase") return text.toUpperCase();
  if (textTransform === "lowercase") return text.toLowerCase();
  if (textTransform === "capitalize") {
    return text.replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => {
      return space + letter.toUpperCase();
    });
  }
  return text;
}

const solid = ({ fills }: IrTextRun): Extract<IrPaint, { type: "solid" }> | undefined =>
  fills.length === 1 && fills[0]!.type === "solid" ? fills[0] : undefined;

/** Markdown for one run. The text is untrusted: every character with a meaning is escaped. */
function markdown(run: IrTextRun): string {
  const paint = solid(run)!;
  const mark = (text: string): string => {
    const words = text.trim();
    if (words === "") return text;
    const before = text.slice(0, text.indexOf(words));
    const after = text.slice(before.length + words.length);
    let marked = words.replace(/[!-/:-@[-`{-~]/g, "\\$&");
    if (run.fontWeight >= BOLD) marked = `**${marked}**`;
    if (run.fontStyle === "italic") marked = `_${marked}_`;
    if (run.textDecoration === "line-through") marked = `~~${marked}~~`;
    if (run.textDecoration === "underline") marked = `<u>${marked}</u>`;
    // Around every run, so that no marker touches a letter of the next one.
    return `${before}<font color="${color(paint.color, paint.opacity)}">${marked}</font>${after}`;
  };
  return shown(run).split("\n").map(mark).join("  \n");
}

/** Markdown drops spaces at the start of a line and joins empty lines. */
const fitsMarkdown = (text: string): boolean =>
  text.split("\n").every((line, index) => !/^\s/.test(line) && (line !== "" || index === 0));

function needsStyledText(node: TextNode): boolean {
  const { runs } = node;
  const mixed = PER_RUN.some((key) => !same(runs, key));
  return mixed || runs.some(({ textDecoration }) => textDecoration !== "none");
}

const canBeStyledText = ({ runs, strokes }: TextNode): boolean =>
  WHOLE_TEXT.every((key) => same(runs, key)) &&
  runs[0]!.letterSpacing === 0 &&
  strokes.length === 0 &&
  runs.every((run) => solid(run) !== undefined) &&
  fitsMarkdown(runs.map(shown).join(""));

function alignment(node: TextNode, scope: Scope): Property[] {
  const style: Property[] = [];
  if (node.align === "justify") {
    scope.warn(node.id, "align", "Justified text becomes left aligned");
  } else if (node.align !== "left") {
    style.push(["horizontal-alignment", node.align]);
  }
  if (node.verticalAlign !== "top") style.push(["vertical-alignment", node.verticalAlign]);
  return style;
}

function lineHeight(node: TextNode, { lineHeight: height }: IrTextRun, scope: Scope): Property[] {
  if (Math.abs(height - NATURAL_LINE_HEIGHT) < 0.005) return [];
  const message = "Slint scales the line height of the font, so lines can be a little off";
  scope.warn(node.id, "lineHeight", message);
  return [["line-height-factor", number(height / NATURAL_LINE_HEIGHT)]];
}

function styledText(node: TextNode, scope: Scope): Element {
  const run = node.runs[0]!;
  if (node.runs.some(({ fontWeight }) => fontWeight !== 400 && fontWeight !== 700)) {
    scope.warn(node.id, "fontWeight", "A text with several styles is regular or bold only");
  }
  return element("StyledText", [
    ["text", `@markdown(${string(node.runs.map(markdown).join(""))})`],
    ["default-font-family", tokenOr(node, "fontFamilies", string(run.fontFamily), scope)],
    ["default-font-size", tokenOr(node, "fontSize", px(run.fontSize), scope)],
    ...lineHeight(node, run, scope),
    ...alignment(node, scope),
  ]);
}

function textColor(node: TextNode, run: IrTextRun, scope: Scope): string {
  const property = "fill";
  const paint = run.fills.find(({ type }) => type !== "image");
  if (run.fills.length > 1 || paint !== run.fills[0]) {
    scope.warn(node.id, "fills", "A text has one fill and no picture");
  }
  if (paint === undefined || paint.type === "image") return "transparent";
  return brush(
    paint,
    node,
    { node: node.id, property: "fills", token: node.tokens["fill"], scope },
    (fill) => colorTokenOr(node, property, fill, scope),
  );
}

function outline(node: TextNode, scope: Scope): Property[] {
  const stroke = node.strokes[0];
  if (!stroke) return [];
  if (node.strokes.length > 1) scope.warn(node.id, "strokes", "A text has one stroke");
  if (stroke.style !== "solid") scope.warn(node.id, "strokes", "A dashed stroke becomes solid");
  if (stroke.alignment === "inner") {
    scope.warn(node.id, "strokes", "An inner stroke of a text is drawn on the outline");
  }
  const { paint } = stroke;
  if (paint.type === "image") {
    scope.warn(node.id, "strokes", "A stroke with a picture is left out");
    return [];
  }
  const target = { node: node.id, property: "strokes", token: node.tokens["strokeColor"], scope };
  return [
    [
      "stroke",
      brush(paint, node, target, (fill) => colorTokenOr(node, "strokeColor", fill, scope)),
    ],
    ["stroke-width", tokenOr(node, "strokeWidth", px(stroke.width), scope)],
    ["stroke-style", stroke.alignment === "outer" ? "outside" : "center"],
  ];
}

function plainText(node: TextNode, scope: Scope): Element {
  const { runs } = node;
  // The style that most of the text has.
  const run = runs.reduce((longest, other) =>
    other.text.length > longest.text.length ? other : longest,
  );
  for (const key of [...WHOLE_TEXT, ...PER_RUN]) {
    if (!same(runs, key))
      scope.warn(node.id, key, "The whole text takes the style of its longest run");
  }
  if (run.textDecoration !== "none") {
    scope.warn(node.id, "textDecoration", "The underline or strike-through is left out");
  }
  return element("Text", [
    ["text", string(runs.map(shown).join(""))],
    ["font-family", tokenOr(node, "fontFamilies", string(run.fontFamily), scope)],
    ["font-size", tokenOr(node, "fontSize", px(run.fontSize), scope)],
    ["font-weight", tokenOr(node, "fontWeight", number(run.fontWeight), scope)],
    ...(run.fontStyle === "italic" ? [["font-italic", "true"] as const] : []),
    ["color", textColor(node, run, scope)],
    ...(run.letterSpacing === 0
      ? []
      : [
          ["letter-spacing", tokenOr(node, "letterSpacing", px(run.letterSpacing), scope)] as const,
        ]),
    ...lineHeight(node, run, scope),
    ...(node.growType === "auto-width" ? [] : [["wrap", "word-wrap"] as const]),
    ...alignment(node, scope),
    ...outline(node, scope),
  ]);
}

export function textElement(node: TextNode, scope: Scope): Element {
  for (const { fontFamily } of node.runs) scope.fonts.add(fontFamily);
  if (node.fills.length > 0) scope.warn(node.id, "fills", "The background of a text is left out");
  const styled = needsStyledText(node) && canBeStyledText(node);
  return styled ? styledText(node, scope) : plainText(node, scope);
}
