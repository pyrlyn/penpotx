import type { Board, LibraryComponent, Penpot, Shape } from "@penpot/plugin-types";
import { readLayout, readLayoutChild, readSizing } from "./layout.ts";
import { pathData } from "./path.ts";
import {
  bounded,
  capped,
  coordinate,
  known,
  label,
  length,
  Reader,
  readTokenSets,
  unit,
} from "./reader.ts";
import type { Node, PendingAsset } from "./reader.ts";
import { readEffects, readFills, readStrokes, type Scope } from "./style.ts";
import { readText } from "./text.ts";
import type { Design, DesignAsset, DesignMessage } from "./types.ts";

/** The part of the `penpot` global the adapter reads; tests pass a fake. */
export type DesignApi = Pick<Penpot, "selection" | "library">;

// The limits of `parseIr`, checked while walking so a huge selection stops early. They are not
// imported, because `@penpotx/ir` brings zod into the plugin code; a test compares the numbers.
export const MAX_NODES = 10_000;
export const MAX_DEPTH = 64;
const MAX_CHILDREN = 1000;

const HORIZONTAL = ["left", "right", "leftright", "center", "scale"] as const;
const VERTICAL = ["top", "bottom", "topbottom", "center", "scale"] as const;
const BLEND_MODES = [
  "normal",
  "darken",
  "multiply",
  "color-burn",
  "lighten",
  "screen",
  "color-dodge",
  "overlay",
  "soft-light",
  "hard-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
] as const;

function readRadius(shape: Shape, { warn }: Scope) {
  const corner = (value: number) => bounded(value, length, "borderRadius", warn);
  const radius = {
    topLeft: corner(shape.borderRadiusTopLeft),
    topRight: corner(shape.borderRadiusTopRight),
    bottomRight: corner(shape.borderRadiusBottomRight),
    bottomLeft: corner(shape.borderRadiusBottomLeft),
  };
  return Object.values(radius).some((value) => value > 0) ? { radius } : {};
}

function readTokens(shape: Shape, { reader, warn }: Scope): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const [property, name] of Object.entries(shape.tokens ?? {})) {
    if (reader.tokenNames.has(name)) tokens[property] = name;
    else warn(property, `The token ${name} is not in the file's token sets; the value is used`);
  }
  return tokens;
}

function componentVariant(component: LibraryComponent, { warn }: Scope): Record<string, string> {
  if (!component.isVariant()) return {};
  return Object.fromEntries(
    Object.entries(component.variantProps).map(([property, value]) => [
      label(property, "component", warn),
      label(value, "component", warn),
    ]),
  );
}

/** Only the outermost shape of an instance refers to the component; the shapes inside do not. */
function readComponent(shape: Shape, scope: Scope): { component?: string } {
  if (!shape.isComponentHead()) return {};
  const component = shape.component();
  if (!component) {
    scope.warn("component", "The component's library is not available; the instance is a copy");
    return {};
  }
  if (!scope.reader.components.has(component.id)) {
    scope.reader.components.set(component.id, {
      id: component.id,
      name: label(component.name, "component", scope.warn),
      path: label(component.path ?? "", "component", scope.warn),
      variant: componentVariant(component, scope),
    });
  }
  return { component: component.id };
}

/** What every node has. */
function readBase(shape: Shape, parent: Shape | undefined, scope: Scope) {
  const { warn } = scope;
  const blendMode = known(shape.blendMode, BLEND_MODES, "blendMode", warn);
  const inLayout = parent?.type === "board" && (parent.flex ?? parent.grid) !== undefined;
  const layoutChild = inLayout ? readLayoutChild(shape, warn) : undefined;
  const horizontal = known(shape.constraintsHorizontal, HORIZONTAL, "constraints", warn);
  const vertical = known(shape.constraintsVertical, VERTICAL, "constraints", warn);
  if (shape.flipX || shape.flipY) warn("flip", "A mirrored shape is not supported");
  return {
    id: shape.id,
    name: label(shape.name, "name", warn),
    hidden: shape.hidden,
    x: bounded(parent ? shape.parentX : shape.x, coordinate, "x", warn),
    y: bounded(parent ? shape.parentY : shape.y, coordinate, "y", warn),
    width: bounded(shape.width, length, "width", warn),
    height: bounded(shape.height, length, "height", warn),
    rotation: bounded(shape.rotation, { min: -360, max: 360, fallback: 0 }, "rotation", warn),
    opacity: bounded(shape.opacity, unit, "opacity", warn),
    ...(blendMode ? { blendMode } : {}),
    // A layout places its children, so constraints only matter without one.
    ...(parent && !inLayout && horizontal && vertical
      ? { constraints: { horizontal, vertical } }
      : {}),
    ...(layoutChild ? { layoutChild } : {}),
    effects: readEffects(shape, scope),
    tokens: readTokens(shape, scope),
    ...readComponent(shape, scope),
  };
}

const IMAGE_SCALE = 2;

/**
 * An image node for a shape the IR can only carry as a render. The render is upright and already
 * has the shape's rotation, opacity and effects, so the node takes its outer box and no styles.
 */
function exportedNode(
  shape: Shape,
  type: "svg" | "png",
  base: ReturnType<typeof readBase>,
  { reader, name, warn }: Scope,
): Node {
  const { bounds } = shape;
  const scale = type === "png" ? IMAGE_SCALE : 1;
  reader.assets.set(shape.id, {
    id: shape.id,
    mediaType: type === "png" ? "image/png" : "image/svg+xml",
    width: bounded(bounds.width * scale, length, "width", warn),
    height: bounded(bounds.height * scale, length, "height", warn),
    owner: name,
    load: () => shape.export(type === "png" ? { type, scale } : { type }),
  });
  return {
    ...base,
    kind: "image",
    asset: shape.id,
    x: bounded(base.x + bounds.x - shape.x, coordinate, "x", warn),
    y: bounded(base.y + bounds.y - shape.y, coordinate, "y", warn),
    width: bounded(bounds.width, length, "width", warn),
    height: bounded(bounds.height, length, "height", warn),
    rotation: 0,
    opacity: 1,
    effects: [],
    tokens: {},
  };
}

function readChildren(parent: Shape & { children: Shape[] }, depth: number, scope: Scope): Node[] {
  return capped(parent.children, MAX_CHILDREN, "children", scope.warn).flatMap(
    (child) => readNode(child, parent, depth + 1, scope.reader) ?? [],
  );
}

function readBoard(shape: Board, scope: Scope) {
  const layout = readLayout(shape, scope.warn);
  return {
    clip: shape.clipContent,
    ...(layout ? { layout } : {}),
    sizing: readSizing(shape),
    ...readRadius(shape, scope),
  };
}

function readNode(
  shape: Shape,
  parent: Shape | undefined,
  depth: number,
  reader: Reader,
): Node | undefined {
  reader.nodes += 1;
  if (reader.nodes > MAX_NODES) {
    throw new Error(`The selection has more than ${String(MAX_NODES)} shapes. Select less.`);
  }
  if (depth > MAX_DEPTH) {
    throw new Error(`"${shape.name}" is nested deeper than ${String(MAX_DEPTH)} levels.`);
  }
  const scope: Scope = { reader, id: shape.id, name: shape.name, warn: reader.for(shape.id) };

  // Decided first: a text that is left out must not leave warnings or assets of its own behind.
  const text = shape.type === "text" ? readText(shape, scope) : undefined;
  if (shape.type === "text" && !text) return undefined;

  const base = readBase(shape, parent, scope);
  const painted = (fills = shape.fills) => ({
    fills: readFills(fills, "fills", scope),
    strokes: readStrokes(shape.strokes, scope),
  });

  switch (shape.type) {
    case "board":
      return {
        ...base,
        kind: "board",
        ...painted(),
        ...readBoard(shape, scope),
        children: readChildren(shape, depth, scope),
      };
    case "group":
      if (shape.isMask()) scope.warn("mask", "A mask is not supported; its shapes are not clipped");
      return {
        ...base,
        kind: "group",
        ...painted(),
        children: readChildren(shape, depth, scope),
      };
    case "rectangle":
      return { ...base, kind: "rect", ...painted(), ...readRadius(shape, scope) };
    case "ellipse":
      return { ...base, kind: "ellipse", ...painted() };
    case "boolean":
      scope.warn("children", "A boolean shape becomes one path; its source shapes are left out");
      return { ...base, kind: "path", ...painted(), d: pathData(shape.commands, shape) };
    case "path":
      return { ...base, kind: "path", ...painted(), d: pathData(shape.commands, shape) };
    case "text":
      // The fills of a text belong to its runs; repeating them here would paint the box.
      return { ...base, kind: "text", ...text!, strokes: readStrokes(shape.strokes, scope) };
    case "svg-raw":
      return exportedNode(shape, "svg", base, scope);
    case "image":
      return exportedNode(shape, "png", base, scope);
  }
}

/** A shape selected together with one of its ancestors is already part of that ancestor. */
function topLevel(shapes: readonly Shape[]): Shape[] {
  const ids = new Set(shapes.map((shape) => shape.id));
  return shapes.filter((shape) => {
    for (let parent = shape.parent; parent; parent = parent.parent) {
      if (ids.has(parent.id)) return false;
    }
    return true;
  });
}

/** One at a time: each asset is held in memory until it is sent to the UI. */
async function loadAssets(pending: Iterable<PendingAsset>): Promise<DesignAsset[]> {
  const assets: DesignAsset[] = [];
  for (const { id, owner, load } of pending) {
    try {
      assets.push({ id, bytes: await load() });
    } catch (error) {
      throw new Error(`Could not export the image of "${owner}".`, { cause: error });
    }
  }
  return assets;
}

/**
 * Reads shapes (the selection, or for example one board) into an IR document with the bytes of its
 * images. Runs in plugin code, so it does not validate: `parseDesignMessage` does, in the UI.
 */
export async function readDesign(
  api: DesignApi,
  shapes: readonly Shape[] = api.selection,
): Promise<Design> {
  if (shapes.length === 0) throw new Error("Nothing is selected.");
  const reader = new Reader();
  // An older Penpot may not have `tokensSource` yet.
  const { tokens } = api.library.tokensSource ?? api.library.local;
  readTokenSets(tokens.sets, reader);

  const roots = capped(topLevel(shapes), MAX_CHILDREN, "nodes", reader.for(""));
  const nodes = roots.flatMap((shape) => readNode(shape, undefined, 1, reader) ?? []);
  if (nodes.length === 0) throw new Error("The selection has nothing to draw.");

  return {
    ir: {
      version: 1,
      nodes,
      assets: [...reader.assets.values()].map(({ id, mediaType, width, height }) => ({
        id,
        mediaType,
        width,
        height,
      })),
      tokenSets: reader.tokenSets,
      components: [...reader.components.values()],
    },
    assets: await loadAssets(reader.assets.values()),
    warnings: reader.warnings,
  };
}

/** Sends a design to the UI iframe. Throws when it cannot be cloned instead of only logging it. */
export function sendDesign(ui: Pick<Penpot["ui"], "sendMessage">, design: Design): void {
  const message: DesignMessage = { type: "design", design };
  ui.sendMessage(message, true);
}
