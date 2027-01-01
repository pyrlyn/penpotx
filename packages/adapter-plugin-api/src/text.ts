import type { Text, TextRange } from "@penpot/plugin-types";
import { bounded, capped, coordinate, known } from "./reader.ts";
import type { Node } from "./reader.ts";
import { readFills, type Scope } from "./style.ts";

type IrText = Extract<Node, { kind: "text" }>;
type Run = IrText["runs"][number];

const MAX_RUNS = 1000;
const MAX_RUN_TEXT = 100_000;
const STYLE_KEYS = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "lineHeight",
  "letterSpacing",
  "textTransform",
  "textDecoration",
  "fills",
] as const satisfies readonly (keyof TextRange)[];

type Piece = { start: number; end: number; range: TextRange };

const isMixed = (range: TextRange): boolean => STYLE_KEYS.some((key) => range[key] === "mixed");

const sameStyle = (a: TextRange, b: TextRange): boolean =>
  STYLE_KEYS.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));

/**
 * Splits a text into pieces of one style. The API has no list of runs, only ranges that answer
 * "mixed", so a mixed range is halved until it is uniform and equal neighbours are joined again.
 */
function pieces(shape: Text, start: number, end: number): Piece[] {
  const range = shape.getRange(start, end);
  if (end - start <= 1 || !isMixed(range)) return [{ start, end, range }];
  const middle = Math.floor((start + end) / 2);
  const joined: Piece[] = [];
  for (const piece of [...pieces(shape, start, middle), ...pieces(shape, middle, end)]) {
    const last = joined.at(-1);
    if (last && sameStyle(last.range, piece.range)) last.end = piece.end;
    else joined.push(piece);
  }
  return joined;
}

function readRun(text: string, range: TextRange, scope: Scope): Run {
  const { warn } = scope;
  const decorations = ["none", "underline", "line-through"] as const;
  const transforms = ["none", "uppercase", "lowercase", "capitalize"] as const;
  const fontStyle = known(range.fontStyle, ["normal", "italic"], "fontStyle", warn);
  const textTransform = known(range.textTransform, transforms, "textTransform", warn);
  const textDecoration = known(range.textDecoration, decorations, "textDecoration", warn);
  const weight = { min: 1, max: 1000, fallback: 400 };
  return {
    text,
    fontFamily: range.fontFamily.slice(0, 256) || "sans-serif",
    fontWeight: Math.round(bounded(range.fontWeight, weight, "fontWeight", warn)),
    fontSize: bounded(range.fontSize, { min: 1, max: 10_000, fallback: 14 }, "fontSize", warn),
    lineHeight: bounded(range.lineHeight, { min: 0, max: 100, fallback: 1.2 }, "lineHeight", warn),
    letterSpacing: bounded(range.letterSpacing, coordinate, "letterSpacing", warn),
    ...(fontStyle ? { fontStyle } : {}),
    ...(textTransform ? { textTransform } : {}),
    ...(textDecoration ? { textDecoration } : {}),
    fills: readFills(range.fills, "fills", scope),
  };
}

/** The text fields of a node, or undefined for a text without characters, which draws nothing. */
export function readText(
  shape: Text,
  scope: Scope,
): Pick<IrText, "runs" | "align" | "verticalAlign" | "growType"> | undefined {
  const { characters } = shape;
  const { warn } = scope;
  if (characters === "") {
    warn("characters", "A text without characters is left out");
    return undefined;
  }
  const runs = pieces(shape, 0, characters.length).map(({ start, end, range }) => {
    if (end - start > MAX_RUN_TEXT) {
      warn("characters", `Cut to ${String(MAX_RUN_TEXT)} characters`);
    }
    return readRun(characters.slice(start, Math.min(end, start + MAX_RUN_TEXT)), range, scope);
  });

  let { align } = shape;
  if (align === "mixed") {
    warn("align", "Alignment per paragraph is not supported; the first one is used");
    ({ align } = shape.getRange(0, 1));
  }
  if (shape.direction === "rtl" || shape.direction === "mixed") {
    warn("direction", "Right-to-left text direction is not supported");
  }
  const kept = known(align, ["left", "center", "right", "justify"], "align", warn);
  return {
    runs: capped(runs, MAX_RUNS, "characters", warn),
    ...(kept ? { align: kept } : {}),
    verticalAlign: shape.verticalAlign ?? "top",
    growType: shape.growType,
  };
}
