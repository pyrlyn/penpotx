import type { IrLayout, IrNode } from "@penpotx/ir";
import type { Scope } from "./scope.ts";
import { element, number, px, type Element, type Property } from "./syntax.ts";
import { tokenOr } from "./tokens.ts";

export type Board = Extract<IrNode, { kind: "board" }>;
type Flex = Extract<IrLayout, { type: "flex" }>;
type Grid = Extract<IrLayout, { type: "grid" }>;
type Item = NonNullable<IrNode["layoutChild"]>;

/** A child of a layout with the element that draws it, which has no place yet. */
export type Child = { node: IrNode; drawn: Element };

export const isAbsolute = ({ layoutChild }: IrNode): boolean => layoutChild?.absolute ?? false;

const SIDES = ["top", "right", "bottom", "left"] as const;
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

function sidesStyle(
  sides: Item["margin"],
  print: (value: number, side: string) => string,
): Property[] {
  const used = SIDES.filter((side) => sides[side] !== 0);
  return used.map((side) => [`padding-${side}`, print(sides[side], capital(side))]);
}

/** Whether a node is as large as what it holds. Slint then finds the size by itself. */
export function hugs(node: IrNode): { horizontal: boolean; vertical: boolean } {
  if (node.kind === "text") {
    const horizontal = node.growType === "auto-width";
    return { horizontal, vertical: horizontal || node.growType === "auto-height" };
  }
  const sizing = node.kind === "board" && node.layout ? node.sizing : undefined;
  return { horizontal: sizing?.horizontal === "auto", vertical: sizing?.vertical === "auto" };
}

/** `width` and `height` of a node that no parent stretches. */
export function sizeStyle(node: IrNode, scope: Scope): Property[] {
  const hugged = hugs(node);
  const side = (name: "width" | "height", hug: boolean): Property[] => {
    if (!hug) return [[name, tokenOr(node, name, px(node[name]), scope)]];
    // A text has its own size already; a rectangle takes that of its parent.
    return node.kind === "text" ? [] : [[name, `self.preferred-${name}`]];
  };
  return [...side("width", hugged.horizontal), ...side("height", hugged.vertical)];
}

const LIMITS = [
  ["min-width", "minWidth", "layoutItemMinW"],
  ["max-width", "maxWidth", "layoutItemMaxW"],
  ["min-height", "minHeight", "layoutItemMinH"],
  ["max-height", "maxHeight", "layoutItemMaxH"],
] as const;

/** The size of a child of a layout. A side in `stretched` is left to the layout. */
function itemSize(
  { node }: Child,
  stretched: { width: boolean; height: boolean },
  scope: Scope,
): Property[] {
  const size = sizeStyle(node, scope).filter(([name]) => !stretched[name as "width" | "height"]);
  const limits = LIMITS.flatMap(([name, key, token]): Property[] => {
    const value = node.layoutChild?.[key];
    const given = name.endsWith("width") ? "width" : "height";
    // Next to a fixed size a limit says nothing new, and Slint refuses both.
    if (value === undefined || size.some(([side]) => side === given)) return [];
    return [[name, tokenOr(node, token, px(value), scope)]];
  });
  return [...size, ...limits];
}

/**
 * Puts the child into the layout. `layout` is what the layout reads. Slint has no margins, so a
 * child with one goes into a layout of its own, which has a padding.
 */
function item({ node, drawn }: Child, size: Property[], layout: Property[], scope: Scope): Element {
  const { margin, zIndex = 0 } = node.layoutChild ?? {};
  const outer: Property[] = zIndex === 0 ? layout : [...layout, ["z", number(zIndex)]];
  const padding = margin
    ? sidesStyle(margin, (value, side) => tokenOr(node, `margin${side}`, px(value), scope))
    : [];
  if (padding.length === 0) return { ...drawn, place: [...size, ...outer] };
  return element("HorizontalLayout", [...outer, ...padding], [{ ...drawn, place: size }]);
}

function gap(
  board: Board,
  name: "rowGap" | "columnGap",
  property: string,
  scope: Scope,
): Property[] {
  const value = board.layout![name];
  return value === 0 ? [] : [[property, tokenOr(board, name, px(value), scope)]];
}

const padding = (board: Board, scope: Scope): Property[] =>
  sidesStyle(board.layout!.padding, (value, side) =>
    tokenOr(board, `padding${side}`, px(value), scope),
  );

function flex(board: Board, layout: Flex, children: Child[], scope: Scope): Element {
  const row = layout.direction.startsWith("row");
  const flexbox = layout.wrap || layout.direction.endsWith("reverse");
  const sizing = ({ node }: Child) => {
    const { horizontalSizing = "fix", verticalSizing = "fix" } = node.layoutChild ?? {};
    return row ? [horizontalSizing, verticalSizing] : [verticalSizing, horizontalSizing];
  };
  // `FlexboxLayout` does not stretch a child along its line.
  const fills = (child: Child) => !flexbox && sizing(child)[0] === "fill";
  const filled = children.some(fills);

  const items = children.map((child) => {
    const { alignSelf = "auto" } = child.node.layoutChild ?? {};
    if (flexbox && sizing(child)[0] === "fill") {
      scope.warn(
        child.node.id,
        "layoutChild",
        "The child keeps its size and does not fill the line",
      );
    }
    const across = sizing(child)[1] === "fill";
    const along = fills(child);
    const size = itemSize(
      child,
      { width: row ? along : across, height: row ? across : along },
      scope,
    );
    const self = across ? "stretch" : alignSelf;
    const place: Property[] = [];
    // With a child that fills the line, the layout would stretch the others too.
    if (filled) place.push([row ? "horizontal-stretch" : "vertical-stretch", along ? "1" : "0"]);
    if (self !== "auto" && self !== layout.alignItems)
      place.push(["cross-axis-self-alignment", self]);
    return item(child, size, place, scope);
  });

  const style: Property[] = [
    ...(flexbox ? [["flex-direction", layout.direction] as const] : []),
    ...(layout.wrap ? [["flex-wrap", "wrap"] as const] : []),
    ["alignment", filled ? "stretch" : layout.justifyContent],
    ["cross-axis-alignment", layout.alignItems],
    ...(layout.wrap ? [["cross-axis-line-alignment", layout.alignContent] as const] : []),
  ];
  if (flexbox) {
    style.push(...gap(board, "columnGap", "spacing-horizontal", scope));
    style.push(...gap(board, "rowGap", "spacing-vertical", scope));
  } else {
    style.push(...gap(board, row ? "columnGap" : "rowGap", "spacing", scope));
  }
  const type = flexbox ? "FlexboxLayout" : row ? "HorizontalLayout" : "VerticalLayout";
  return element(type, [...style, ...padding(board, scope)], items);
}

/** The cell of every child. One without a cell takes the next free one, row by row. */
function cells(layout: Grid, children: Child[]) {
  const taken = new Set<string>();
  const given = children.map(({ node }) => node.layoutChild?.cell);
  for (const cell of given) {
    if (!cell) continue;
    for (let row = cell.row; row < cell.row + cell.rowSpan; row += 1) {
      for (let column = cell.column; column < cell.column + cell.columnSpan; column += 1) {
        taken.add(`${String(row)}/${String(column)}`);
      }
    }
  }
  let next = 0;
  return given.map((cell) => {
    if (cell) return cell;
    for (;;) {
      const row = Math.floor(next / layout.columns.length) + 1;
      const column = (next % layout.columns.length) + 1;
      next += 1;
      if (!taken.has(`${String(row)}/${String(column)}`)) {
        return { row, column, rowSpan: 1, columnSpan: 1 };
      }
    }
  });
}

interface CellAxis {
  at: "x" | "y";
  name: "width" | "height";
  stretch: "horizontal-stretch" | "vertical-stretch";
  align: "start" | "center" | "end" | "stretch";
  /** The track of a child that takes only one. */
  track: Grid["rows"][number] | undefined;
}

/**
 * A child that fills its cell is a child of the grid. Any other goes into a rectangle that does:
 * in the grid itself its size would become the size of the whole track, and it could not be
 * aligned.
 */
function gridItem(child: Child, place: Property[], axes: CellAxis[], scope: Scope): Element {
  const filled = Object.fromEntries(axes.map(({ name, align }) => [name, align === "stretch"]));
  const size = itemSize(child, { width: filled["width"]!, height: filled["height"]! }, scope);
  const direct = axes.every(({ align }) => align === "stretch");
  const limited = (name: string) => direct && size.some(([side]) => side.endsWith(name));
  const tracks = axes.flatMap(({ name, stretch, align, track }): Property[] => {
    if (track?.type === "fixed" && !limited(name)) return [[name, px(track.value)]];
    return [
      ...(align === "stretch" ? [] : [[`min-${name}`, px(child.node[name])] as const]),
      ...(track?.type === "flex" ? [[stretch, number(track.value)] as const] : []),
    ];
  });
  if (direct) return item(child, size, [...place, ...tracks], scope);

  const margin = Object.values(child.node.layoutChild?.margin ?? {}).some((side) => side !== 0);
  const inside = axes.flatMap(({ at, name, align }): Property[] => {
    const room = `parent.${name} - self.${name}`;
    const offset = { start: "0px", stretch: "0px", center: `(${room}) / 2`, end: room }[align];
    if (align === "stretch")
      return [
        [at, offset],
        [name, `parent.${name}`],
      ];
    return margin
      ? [
          [at, offset],
          [name, `self.preferred-${name}`],
        ]
      : [[at, offset]];
  });
  const drawn = item(child, size, inside, scope);
  return element("Rectangle", [...place, ...tracks], [drawn]);
}

function grid(board: Board, layout: Grid, children: Child[], scope: Scope): Element {
  const loses = (message: string) => scope.warn(board.id, "layout", message);
  if (
    [...layout.rows, ...layout.columns].some(({ type }) => type === "percent" || type === "auto")
  ) {
    loses("Slint sizes the percent and auto tracks of a grid by their content");
  }
  if (layout.justifyContent !== "start" || layout.alignContent !== "start") {
    loses("Slint does not align the tracks of a grid");
  }
  const places = cells(layout, children);
  const items = children.map((child, index) => {
    const cell = places[index]!;
    const { horizontalSizing, verticalSizing, alignSelf = "auto" } = child.node.layoutChild ?? {};
    const vertical = alignSelf === "auto" ? layout.alignItems : alignSelf;
    const width: CellAxis = {
      at: "x",
      name: "width",
      stretch: "horizontal-stretch",
      align: horizontalSizing === "fill" ? "stretch" : layout.justifyItems,
      track: cell.columnSpan === 1 ? layout.columns[cell.column - 1] : undefined,
    };
    const height: CellAxis = {
      at: "y",
      name: "height",
      stretch: "vertical-stretch",
      align: verticalSizing === "fill" ? "stretch" : vertical,
      track: cell.rowSpan === 1 ? layout.rows[cell.row - 1] : undefined,
    };
    const place: Property[] = [
      ["row", String(cell.row - 1)],
      ["col", String(cell.column - 1)],
      ...(cell.rowSpan === 1 ? [] : [["rowspan", String(cell.rowSpan)] as const]),
      ...(cell.columnSpan === 1 ? [] : [["colspan", String(cell.columnSpan)] as const]),
    ];
    return gridItem(child, place, [width, height], scope);
  });
  return element(
    "GridLayout",
    [
      ...gap(board, "columnGap", "spacing-horizontal", scope),
      ...gap(board, "rowGap", "spacing-vertical", scope),
      ...padding(board, scope),
    ],
    items,
  );
}

/** The layout of a board with the children that take part in it. */
export function layoutElement(board: Board, children: Child[], scope: Scope): Element {
  const layout = board.layout!;
  return layout.type === "flex"
    ? flex(board, layout, children, scope)
    : grid(board, layout, children, scope);
}
