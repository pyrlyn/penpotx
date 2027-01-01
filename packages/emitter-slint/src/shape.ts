import type { IrNode, IrPaint } from "@penpotx/ir";
import { color } from "./color.ts";
import { brush } from "./paint.ts";
import type { Scope } from "./scope.ts";
import { element, number, px, string, type Element, type Property } from "./syntax.ts";
import { colorTokenOr, tokenOr } from "./tokens.ts";

type Kind<K extends IrNode["kind"]> = Extract<IrNode, { kind: K }>;
type Radius = NonNullable<Kind<"rect">["radius"]>;
type Stroke = IrNode["strokes"][number];
type Brush = Exclude<IrPaint, { type: "image" }>;

const SQUARE: Radius = { topLeft: 0, topRight: 0, bottomRight: 0, bottomLeft: 0 };
const CORNERS = [
  ["topLeft", "top-left", "borderRadiusTopLeft"],
  ["topRight", "top-right", "borderRadiusTopRight"],
  ["bottomRight", "bottom-right", "borderRadiusBottomRight"],
  ["bottomLeft", "bottom-left", "borderRadiusBottomLeft"],
] as const;

/** How far outside the box a stroke ends. */
const outset = ({ alignment, width }: Stroke): number =>
  ({ inner: 0, center: width / 2, outer: width })[alignment];

function fillBrush(node: IrNode, paint: Brush, scope: Scope): string {
  const target = { node: node.id, property: "fills", token: node.tokens["fill"], scope };
  return brush(paint, node, target, (fill) => colorTokenOr(node, "fill", fill, scope));
}

/** The brush and the width of a stroke, or undefined for one that Slint cannot draw at all. */
function strokeStyle(
  node: IrNode,
  stroke: Stroke,
  scope: Scope,
): { paint: string; width: string } | undefined {
  if (stroke.style !== "solid") scope.warn(node.id, "strokes", "A dashed stroke becomes solid");
  const { paint } = stroke;
  if (paint.type === "image") {
    scope.warn(node.id, "strokes", "A stroke with a picture is left out");
    return undefined;
  }
  const target = { node: node.id, property: "strokes", token: node.tokens["strokeColor"], scope };
  return {
    paint: brush(paint, node, target, (fill) => colorTokenOr(node, "strokeColor", fill, scope)),
    width: tokenOr(node, "strokeWidth", px(stroke.width), scope),
  };
}

function radiusStyle(radius: Radius, print: (value: number, token: string) => string): Property[] {
  const values = CORNERS.map(([corner, , token]) => print(radius[corner], token));
  if (CORNERS.every(([corner]) => radius[corner] === 0)) return [];
  if (values.every((value) => value === values[0])) return [["border-radius", values[0]!]];
  return CORNERS.map(([, name], index) => [`border-${name}-radius`, values[index]!]);
}

/** A rectangle over the whole box. It has a position, so a parent that hugs does not count it. */
function layer(style: Property[], children: Element[] = [], out = 0): Element {
  const size = (side: string) => `parent.${side}${out === 0 ? "" : ` + ${px(2 * out)}`}`;
  return {
    type: "Rectangle",
    place: [
      ["x", px(-out)],
      ["y", px(-out)],
      ["width", size("width")],
      ["height", size("height")],
    ],
    style,
    children,
  };
}

function picture(asset: string, fit: "cover" | "fill", opacity: number, scope: Scope): Element {
  return {
    ...element("Image", [
      ["source", scope.image(asset)],
      ["image-fit", fit],
      ...(opacity === 1 ? [] : [["opacity", number(opacity)] as const]),
    ]),
    place: [
      ["width", "100%"],
      ["height", "100%"],
    ],
  };
}

interface Box {
  radius?: Radius | undefined;
  /** Drawn above the fills and below the strokes. */
  content?: Element[];
  clip?: boolean;
}

/** A rectangle with fills, content and strokes. Penpot lists the topmost paint first. */
export function boxElement(node: IrNode, box: Box, scope: Scope): Element {
  const { radius = SQUARE, content = [], clip = false } = box;
  const corners = radiusStyle(radius, (value, token) => tokenOr(node, token, px(value), scope));
  const style: Property[] = [];
  const layers: Element[] = [];
  for (const paint of node.fills.toReversed()) {
    if (paint.type === "image") {
      const fit = paint.keepAspectRatio ? "cover" : "fill";
      const image = picture(paint.asset, fit, paint.opacity, scope);
      layers.push(layer([["clip", "true"], ...corners], [image]));
    } else {
      const background: Property = ["background", fillBrush(node, paint, scope)];
      if (style.length === 0 && layers.length === 0) style.push(background);
      else layers.push(layer([background, ...corners]));
    }
  }

  const strokes = node.strokes.toReversed();
  const border: Property[] = [];
  const lines: Element[] = [];
  for (const stroke of strokes) {
    const drawn = strokeStyle(node, stroke, scope);
    if (!drawn) continue;
    const line: Property[] = [
      ["border-width", drawn.width],
      ["border-color", drawn.paint],
    ];
    const out = outset(stroke);
    if (out === 0 && strokes.length === 1 && layers.length + content.length === 0) {
      border.push(...line);
    } else {
      const wider = (value: number) => (value === 0 ? 0 : value + out);
      const around = radiusStyle(radius, (value) => px(wider(value)));
      lines.push(layer([...line, ...(out === 0 ? corners : around)], [], out));
    }
  }

  style.push(...corners, ...border);
  // A clipped box would also cut a stroke that lies outside of it.
  if (clip && content.length > 0 && node.strokes.some((stroke) => outset(stroke) > 0)) {
    const inner = element("Rectangle", [["clip", "true"], ...corners], content);
    return element("Rectangle", style, [...layers, inner, ...lines]);
  }
  if (clip && content.length > 0) style.push(["clip", "true"]);
  return element("Rectangle", style, [...layers, ...content, ...lines]);
}

/** SVG path data of an ellipse that is `out` larger than the box on every side. */
function ellipsePath({ width, height }: IrNode, out: number): string {
  const [rx, ry] = [Math.max(width / 2 + out, 0), Math.max(height / 2 + out, 0)];
  const [left, right, middle] = [width / 2 - rx, width / 2 + rx, height / 2].map(number);
  const arc = (to: string) => `A${number(rx)} ${number(ry)} 0 0 1 ${to} ${middle!}`;
  return `M${left!} ${middle!}${arc(right!)}${arc(left!)}Z`;
}

/** A shape made of `Path` elements, one for each fill and stroke. */
function outlined(
  node: IrNode,
  commands: (out: number) => string,
  rule: Property[],
  scope: Scope,
): Element {
  const path = (out: number, style: Property[]): Element =>
    element("Path", [
      // Without a view box Slint stretches the path to the element.
      ["viewbox-width", number(node.width)],
      ["viewbox-height", number(node.height)],
      ["commands", string(commands(out))],
      ...style,
    ]);
  const paths: Element[] = [];
  for (const paint of node.fills.toReversed()) {
    if (paint.type === "image") {
      scope.warn(node.id, "fills", "A picture in a shape that is no rectangle is left out");
    } else {
      paths.push(path(0, [...rule, ["fill", fillBrush(node, paint, scope)]]));
    }
  }
  for (const stroke of node.strokes.toReversed()) {
    const drawn = strokeStyle(node, stroke, scope);
    if (!drawn) continue;
    const middle = outset(stroke) - stroke.width / 2;
    paths.push(
      path(middle, [
        ["stroke", drawn.paint],
        ["stroke-width", drawn.width],
      ]),
    );
  }
  return paths.length === 1 ? paths[0]! : element("Rectangle", [], paths);
}

export function ellipseElement(node: Kind<"ellipse">, scope: Scope): Element {
  if (node.width !== node.height) return outlined(node, (out) => ellipsePath(node, out), [], scope);
  const round = node.width / 2;
  const radius = { topLeft: round, topRight: round, bottomRight: round, bottomLeft: round };
  return boxElement(node, { radius }, scope);
}

export function pathElement(node: Kind<"path">, scope: Scope): Element {
  if (node.strokes.some(({ alignment }) => alignment !== "center")) {
    scope.warn(node.id, "strokes", "The stroke of a path is drawn on its line");
  }
  const rule: Property[] = node.fillRule === "evenodd" ? [["fill-rule", "evenodd"]] : [];
  return outlined(node, () => node.d, rule, scope);
}

export function imageElement(node: Kind<"image">, scope: Scope): Element {
  const image = picture(node.asset, "fill", 1, scope);
  const plain = node.radius === undefined && node.fills.length + node.strokes.length === 0;
  if (plain && node.effects.length === 0) return { ...image, place: [] };
  return boxElement(node, { radius: node.radius, content: [image], clip: true }, scope);
}

/** What applies to a node of every kind. */
export function commonStyle(node: IrNode, type: string, scope: Scope): Property[] {
  const style: Property[] = [];
  if (node.hidden) style.push(["visible", "false"]);
  if (node.opacity !== 1) {
    style.push(["opacity", tokenOr(node, "opacity", number(node.opacity), scope)]);
  }
  if (node.rotation !== 0) style.push(["transform-rotation", `${number(node.rotation)}deg`]);
  if (node.blendMode !== "normal") {
    scope.warn(node.id, "blendMode", `The blend mode ${node.blendMode} is left out`);
  }
  const drawn = new Set<string>();
  for (const effect of node.effects) {
    if (effect.type === "layer-blur" || effect.type === "background-blur") {
      scope.warn(node.id, "effects", `The ${effect.type} is left out`);
      continue;
    }
    if (type !== "Rectangle" || node.kind === "group" || drawn.has(effect.type)) {
      const message = drawn.has(effect.type)
        ? `Only the first ${effect.type} is kept`
        : `The ${effect.type} of a shape that is no rectangle is left out`;
      scope.warn(node.id, "effects", message);
      continue;
    }
    drawn.add(effect.type);
    if (effect.type === "inner-shadow" || effect.spread !== 0) {
      scope.warn(node.id, "effects", "Only the Skia renderer draws inner shadows and spread");
    }
    style.push(
      [`${effect.type}-offset-x`, px(effect.offsetX)],
      [`${effect.type}-offset-y`, px(effect.offsetY)],
      [`${effect.type}-blur`, px(effect.blur)],
      ...(effect.spread === 0 ? [] : [[`${effect.type}-spread`, px(effect.spread)] as const]),
      [`${effect.type}-color`, color(effect.color, effect.opacity)],
    );
  }
  return style;
}
