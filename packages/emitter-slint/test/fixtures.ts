import { parseIr, type IrDocument, type IrNodeInput } from "@penpotx/ir";
import gridGallery from "../../ir/test/fixtures/grid-gallery.json" with { type: "json" };
import loginCard from "../../ir/test/fixtures/login-card.json" with { type: "json" };

export function parsed(input: unknown): IrDocument {
  const result = parseIr(input);
  if (!result.success) throw new Error(JSON.stringify(result.issues));
  return result.data;
}

/** A document with these nodes and one picture, `photo`. */
export const withNodes = (...nodes: IrNodeInput[]): IrDocument =>
  parsed({
    version: 1,
    nodes,
    assets: [{ id: "photo", mediaType: "image/png", width: 20, height: 10 }],
  });

const solid = (color: string, opacity = 1) => ({ type: "solid" as const, color, opacity });
const box = { x: 0, y: 0, width: 40, height: 20 };
const round = (value: number) => ({
  topLeft: value,
  topRight: value,
  bottomRight: value,
  bottomLeft: value,
});
const run = (text: string, style: object = {}) => ({
  text,
  fontFamily: "Inter",
  fontSize: 14,
  fills: [solid("#222222")],
  ...style,
});
const text = (id: string, place: object, runs: object[], style: object = {}): IrNodeInput =>
  ({ id, kind: "text", ...box, width: 180, ...place, runs, ...style }) as IrNodeInput;

/** Every kind of shape, paint, stroke, effect and constraint on a board without a layout. */
const shapes = withNodes({
  id: "shapes",
  kind: "board",
  name: "Shapes\n} // not code",
  ...box,
  width: 400,
  height: 300,
  fills: [solid("#ffffff")],
  children: [
    {
      id: "layers",
      kind: "rect",
      name: "Layers",
      ...box,
      x: 10,
      y: 10,
      radius: { ...round(4), topRight: 10 },
      fills: [solid("#0000ff", 0.25), { type: "image", asset: "photo" }, solid("#ff0000")],
      strokes: [
        { paint: solid("#000000"), width: 2, alignment: "outer" },
        { paint: solid("#00ff00"), width: 2, alignment: "inner" },
      ],
    },
    {
      id: "gradients",
      kind: "rect",
      ...box,
      x: 70,
      y: 10,
      fills: [
        {
          type: "linear-gradient",
          start: { x: 0.25, y: 0 },
          end: { x: 0.75, y: 1 },
          stops: [
            { color: "#ff0000", offset: 0 },
            { color: "#0000ff", offset: 1, opacity: 0.5 },
          ],
        },
      ],
      strokes: [{ paint: solid("#000000"), width: 1, alignment: "inner" }],
    },
    { id: "oval", kind: "ellipse", ...box, x: 130, y: 10, fills: [solid("#ffcc00")] },
    {
      id: "curve",
      kind: "path",
      ...box,
      x: 190,
      y: 10,
      d: "M0 0h40v20h-40z M10 5h20v10h-20z",
      fillRule: "evenodd",
      fills: [solid("#336699")],
      strokes: [{ paint: solid("#000000"), width: 1, alignment: "outer", style: "dotted" }],
    },
    {
      id: "photo-node",
      kind: "image",
      asset: "photo",
      ...box,
      x: 250,
      y: 10,
      radius: round(6),
      rotation: 15,
      opacity: 0.5,
    },
    {
      id: "clipped",
      kind: "board",
      ...box,
      x: 310,
      y: 10,
      radius: round(8),
      fills: [solid("#eeeeee")],
      strokes: [{ paint: solid("#222222"), width: 4 }],
      effects: [
        { type: "drop-shadow", offsetX: 1, offsetY: 2, blur: 3, spread: 1, color: "#000000" },
        { type: "drop-shadow", blur: 9, color: "#000000" },
        { type: "background-blur", radius: 4 },
      ],
      children: [{ id: "dot", kind: "ellipse", ...box, width: 20, fills: [solid("#cc0000")] }],
    },
    ...(["left", "right", "leftright", "center", "scale"] as const).map(
      (horizontal, index): IrNodeInput => ({
        id: `constraint-${horizontal}`,
        kind: "rect",
        ...box,
        x: 20 + index * 60,
        y: 60,
        fills: [solid("#999999")],
        constraints: {
          horizontal,
          vertical: (["top", "bottom", "topbottom", "center", "scale"] as const)[index]!,
        },
      }),
    ),
    text("decorated", { x: 10, y: 100 }, [
      run("Plain, *stars* \\{1} "),
      run("bold", { fontWeight: 700, fills: [solid("#cc0000", 0.5)] }),
      run(" and\nunder", { fontStyle: "italic", textDecoration: "underline" }),
    ]),
    text("two-sizes", { x: 10, y: 150 }, [
      run("The longest run wins ", { lineHeight: 1.5 }),
      run("big", { fontSize: 20 }),
    ]),
    text(
      "outlined",
      { x: 10, y: 190 },
      [run('say "hi"\t', { textTransform: "capitalize", letterSpacing: 2 })],
      {
        align: "justify",
        verticalAlign: "center",
        growType: "auto-width",
        strokes: [{ paint: solid("#0000ff"), width: 1, alignment: "outer" }],
      },
    ),
  ],
});

const tile = (id: string, layoutChild: object = {}): IrNodeInput => ({
  id,
  kind: "rect",
  ...box,
  fills: [solid("#4477aa")],
  layoutChild,
});

/** Layouts inside layouts, with every way to size and align a child. */
const layouts = withNodes({
  id: "layouts",
  kind: "board",
  name: "Layouts",
  ...box,
  width: 400,
  height: 300,
  layout: {
    type: "flex",
    direction: "column",
    rowGap: 10,
    padding: { top: 10, right: 20, bottom: 10, left: 20 },
  },
  children: [
    {
      id: "row",
      kind: "board",
      name: "Row",
      ...box,
      width: 360,
      layout: { type: "flex", direction: "row", columnGap: 4, alignItems: "center" },
      layoutChild: { horizontalSizing: "fill" },
      children: [
        tile("fixed"),
        tile("fill", { horizontalSizing: "fill", minWidth: 10, maxWidth: 200 }),
        tile("tall", { verticalSizing: "fill", margin: { top: 2, right: 0, bottom: 2, left: 8 } }),
        tile("low", { alignSelf: "end", zIndex: 2 }),
        { ...tile("unseen"), hidden: true },
      ],
    },
    {
      id: "wrapped",
      kind: "board",
      name: "Wrapped",
      ...box,
      width: 100,
      height: 50,
      layout: {
        type: "flex",
        direction: "row-reverse",
        wrap: true,
        columnGap: 4,
        rowGap: 6,
        justifyContent: "space-between",
        alignContent: "end",
      },
      children: [tile("a"), tile("b"), tile("c", { horizontalSizing: "fill" })],
    },
    {
      id: "hug",
      kind: "board",
      name: "Hug",
      ...box,
      fills: [solid("#ffee99")],
      sizing: { horizontal: "auto", vertical: "auto" },
      layout: {
        type: "flex",
        direction: "row",
        padding: { top: 4, right: 4, bottom: 4, left: 4 },
      },
      children: [tile("inside"), { ...tile("badge", { absolute: true }), x: 35, y: -5 }],
    },
    {
      id: "table",
      kind: "board",
      name: "Table",
      ...box,
      width: 200,
      height: 60,
      layout: {
        type: "grid",
        rows: [{ type: "flex" }, { type: "fixed", value: 20 }],
        columns: [
          { type: "fixed", value: 50 },
          { type: "flex", value: 2 },
        ],
        columnGap: 2,
      },
      children: [
        tile("wide", { cell: { row: 2, column: 1, columnSpan: 2 }, horizontalSizing: "fill" }),
        tile("first", { horizontalSizing: "fill", verticalSizing: "fill" }),
        tile("second", { horizontalSizing: "fill", alignSelf: "center" }),
      ],
    },
  ],
});

/** A component with two equal instances and one that was changed, and tokens of every type. */
const button = (id: string, x: number, color: string): IrNodeInput => ({
  id,
  kind: "rect",
  component: "button",
  ...box,
  x,
  radius: round(8),
  fills: [solid(color, id === "changed" ? 0.5 : 1)],
  tokens: { fill: "color.primary", borderRadiusTopLeft: "radius.m" },
});
const components = parsed({
  version: 1,
  nodes: [
    {
      id: "page",
      kind: "board",
      name: "Text",
      ...box,
      width: 200,
      height: 50,
      children: [
        button("one", 0, "#0055ff"),
        button("two", 50, "#0055ff"),
        button("changed", 100, "#0055ff"),
        button("other", 150, "#ff0000"),
      ],
    },
  ],
  components: [{ id: "button", name: "Button", path: "Forms / Button", variant: { on: "1 é" } }],
  tokenSets: [
    {
      name: "old",
      active: false,
      tokens: [{ name: "unused", type: "color", value: "#123456" }],
    },
    {
      name: "base",
      tokens: [
        { name: "color.primary", type: "color", value: "#fff" },
        { name: "color-primary", type: "color", value: "#01020380" },
        { name: "radius.m", type: "borderRadius", value: "{base}", resolved: "8" },
        { name: "2xl", type: "spacing", value: "32px" },
        { name: "faded", type: "opacity", value: "40%" },
        { name: "count", type: "number", value: "-1.5" },
        { name: "strong", type: "fontWeights", value: "700" },
        { name: "body", type: "fontFamilies", value: 'Inter "Tight"' },
        { name: "lift", type: "shadow", value: "0 1px 2px #000" },
        { name: "relative", type: "fontSizes", value: "1.5rem" },
      ],
    },
    { name: "brand", tokens: [{ name: "color.primary", type: "color", value: "#0055ff" }] },
  ],
});

export const fixtures: Record<string, IrDocument> = {
  "login-card": parsed(loginCard),
  "grid-gallery": parsed(gridGallery),
  shapes,
  layouts,
  components,
};
