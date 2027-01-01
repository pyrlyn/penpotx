import type { Board, CommonLayout, LayoutCellProperties, Shape } from "@penpot/plugin-types";
import { bounded, known, label, length } from "./reader.ts";
import type { Node, Warn } from "./reader.ts";

type IrBoard = Extract<Node, { kind: "board" }>;
type Layout = NonNullable<IrBoard["layout"]>;
type LayoutChild = NonNullable<Node["layoutChild"]>;
type Cell = NonNullable<LayoutChild["cell"]>;
type Track = Extract<Layout, { type: "grid" }>["rows"][number];

const DISTRIBUTION = [
  "start",
  "center",
  "end",
  "space-between",
  "space-around",
  "space-evenly",
  "stretch",
] as const;
const ALIGNMENT = ["start", "end", "center", "stretch"] as const;
const MAX_TRACKS = 1000;

/**
 * Penpot keeps all four sides, but a "simple" padding or margin uses only the vertical and the
 * horizontal value; the other sides may hold old numbers.
 */
function sides(
  source: {
    simple: boolean;
    vertical: number;
    horizontal: number;
    top: number;
    right: number;
    bottom: number;
    left: number;
  },
  property: string,
  warn: Warn,
) {
  const { simple, vertical, horizontal } = source;
  const side = (value: number) => bounded(value, length, property, warn);
  return {
    top: side(simple ? vertical : source.top),
    right: side(simple ? horizontal : source.right),
    bottom: side(simple ? vertical : source.bottom),
    left: side(simple ? horizontal : source.left),
  };
}

function common(layout: CommonLayout, warn: Warn) {
  const justifyContent = known(layout.justifyContent, DISTRIBUTION, "layout", warn);
  const alignItems = known(layout.alignItems, ALIGNMENT, "layout", warn);
  const alignContent = known(layout.alignContent, DISTRIBUTION, "layout", warn);
  return {
    rowGap: bounded(layout.rowGap, length, "rowGap", warn),
    columnGap: bounded(layout.columnGap, length, "columnGap", warn),
    padding: sides(
      {
        simple: layout.paddingType !== "multiple",
        vertical: layout.verticalPadding,
        horizontal: layout.horizontalPadding,
        top: layout.topPadding,
        right: layout.rightPadding,
        bottom: layout.bottomPadding,
        left: layout.leftPadding,
      },
      "padding",
      warn,
    ),
    ...(justifyContent ? { justifyContent } : {}),
    ...(alignItems ? { alignItems } : {}),
    ...(alignContent ? { alignContent } : {}),
  };
}

export function readLayout(board: Board, warn: Warn): Layout | undefined {
  const { flex, grid } = board;
  if (flex) {
    return { type: "flex", direction: flex.dir, wrap: flex.wrap === "wrap", ...common(flex, warn) };
  }
  if (!grid) return undefined;
  const tracks = (items: typeof grid.rows): Track[] =>
    items.map(({ type, value }) => ({
      type,
      value: bounded(value, { ...length, fallback: 1 }, "layout", warn),
    }));
  const sizes = [grid.rows.length, grid.columns.length];
  if (sizes.some((size) => size === 0 || size > MAX_TRACKS)) {
    warn("layout", "A grid needs 1 to 1000 rows and columns; the layout is left out");
    return undefined;
  }
  const justifyItems = known(grid.justifyItems, ALIGNMENT, "layout", warn);
  return {
    type: "grid",
    rows: tracks(grid.rows),
    columns: tracks(grid.columns),
    ...common(grid, warn),
    ...(justifyItems ? { justifyItems } : {}),
  };
}

export function readSizing(board: Board): NonNullable<IrBoard["sizing"]> {
  const layout = board.flex ?? board.grid;
  const axis = (own: "auto" | "fix" | undefined, inner: string | undefined) =>
    (own ?? inner) === "auto" ? "auto" : "fix";
  return {
    horizontal: axis(board.horizontalSizing, layout?.horizontalSizing),
    vertical: axis(board.verticalSizing, layout?.verticalSizing),
  };
}

function readCell(cell: LayoutCellProperties, warn: Warn): Cell | undefined {
  // An automatically placed child may have no position yet.
  if (!cell.row || !cell.column) return undefined;
  const line = { min: 1, max: MAX_TRACKS, fallback: 1 };
  return {
    row: bounded(cell.row, line, "layoutCell", warn),
    column: bounded(cell.column, line, "layoutCell", warn),
    rowSpan: bounded(cell.rowSpan, line, "layoutCell", warn),
    columnSpan: bounded(cell.columnSpan, line, "layoutCell", warn),
    ...(cell.areaName ? { area: label(cell.areaName, "layoutCell", warn) } : {}),
  };
}

export function readLayoutChild(shape: Shape, warn: Warn): LayoutChild | undefined {
  const { layoutChild: child, layoutCell } = shape;
  if (!child) return undefined;
  const limits: Partial<Record<"minWidth" | "maxWidth" | "minHeight" | "maxHeight", number>> = {};
  for (const key of ["minWidth", "maxWidth", "minHeight", "maxHeight"] as const) {
    const value = child[key];
    if (value !== null && value !== undefined) limits[key] = bounded(value, length, key, warn);
  }
  const cell = layoutCell ? readCell(layoutCell, warn) : undefined;
  return {
    absolute: child.absolute,
    zIndex: Math.round(
      bounded(child.zIndex, { min: -1000, max: 1000, fallback: 0 }, "zIndex", warn),
    ),
    horizontalSizing: child.horizontalSizing,
    verticalSizing: child.verticalSizing,
    alignSelf: child.alignSelf,
    margin: sides(
      {
        simple: child.marginType !== "multiple",
        vertical: child.verticalMargin,
        horizontal: child.horizontalMargin,
        top: child.topMargin,
        right: child.rightMargin,
        bottom: child.bottomMargin,
        left: child.leftMargin,
      },
      "margin",
      warn,
    ),
    ...limits,
    ...(cell ? { cell } : {}),
  };
}
