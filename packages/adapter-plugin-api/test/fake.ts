import type { Penpot, Shape, Token } from "@penpot/plugin-types";

/** A styled stretch of a fake text; `getRange` answers from these like Penpot does. */
export type FakeRun = { text: string } & Record<string, unknown>;
export type FakeShape = {
  type: Shape["type"];
  name: string;
  children?: FakeShape[];
  runs?: FakeRun[];
  component?: FakeComponent;
  mask?: boolean;
  [property: string]: unknown;
};
export type FakeComponent = {
  id: string;
  name: string;
  path: string;
  variantProps?: Record<string, string>;
};
export type FakeFile = {
  shapes: FakeShape[];
  tokenSets?: { name: string; active: boolean; tokens: Partial<Token>[] }[];
};

const RUN_DEFAULTS = {
  fontFamily: "Inter",
  fontSize: "14",
  fontWeight: "400",
  fontStyle: "normal",
  lineHeight: "1.2",
  letterSpacing: "0",
  textTransform: null,
  textDecoration: null,
  align: "left",
  fills: [{ fillColor: "#111111", fillOpacity: 1 }],
};

const SHAPE_DEFAULTS = {
  hidden: false,
  rotation: 0,
  opacity: 1,
  blendMode: "normal",
  flipX: false,
  flipY: false,
  constraintsHorizontal: "left",
  constraintsVertical: "top",
  borderRadiusTopLeft: 0,
  borderRadiusTopRight: 0,
  borderRadiusBottomRight: 0,
  borderRadiusBottomLeft: 0,
  fills: [],
  strokes: [],
  shadows: [],
  tokens: {},
};

/** Like Penpot's ranges: one value per property, or "mixed" when the runs in it differ. */
function getRange(runs: FakeRun[], start: number, end: number): Record<string, unknown> {
  let offset = 0;
  const inside = runs.filter((run) => {
    const from = offset;
    offset += run.text.length;
    return from < end && offset > start;
  });
  return Object.fromEntries(
    Object.keys(RUN_DEFAULTS).map((key) => {
      const values = inside.map((run) => ({ ...RUN_DEFAULTS, ...run })[key]);
      const same = values.every((value) => JSON.stringify(value) === JSON.stringify(values[0]));
      return [key, same ? values[0] : "mixed"];
    }),
  );
}

let nextId = 0;
const uuid = (): string => `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;

/** Adds what a fixture leaves out: defaults, page coordinates, parent links and the methods. */
function makeShape(fake: FakeShape, parent: Record<string, unknown> | null): Shape {
  const { children, runs, component, mask, ...own } = fake;
  const shape: Record<string, unknown> = { ...SHAPE_DEFAULTS, id: uuid(), parent, ...own };
  shape["parentX"] = Number(shape["x"]) - Number(parent?.["x"] ?? 0);
  shape["parentY"] = Number(shape["y"]) - Number(parent?.["y"] ?? 0);
  shape["bounds"] ??= { x: shape["x"], y: shape["y"], width: own["width"], height: own["height"] };
  if (runs) {
    shape["characters"] = runs.map((run) => run.text).join("");
    shape["align"] ??= getRange(runs, 0, Infinity)["align"];
    shape["getRange"] = (start: number, end: number) => getRange(runs, start, end);
  }
  shape["isMask"] = () => mask === true;
  shape["isComponentHead"] = () => component !== undefined;
  shape["component"] = () =>
    component ? { ...component, isVariant: () => component.variantProps !== undefined } : null;
  shape["export"] = async (config: { type: string }) =>
    new TextEncoder().encode(`${config.type} of ${fake.name}`);
  shape["children"] = (children ?? []).map((child) => makeShape(child, shape));
  return shape as unknown as Shape;
}

/** A structural fake of the `penpot` global with the file's top-level shapes selected. */
export function fakePenpot(file: FakeFile): Pick<Penpot, "selection" | "library"> {
  nextId = 0;
  const tokens = { sets: file.tokenSets ?? [] };
  return {
    selection: file.shapes.map((shape) => makeShape(shape, null)),
    library: { local: { tokens } },
  } as unknown as Pick<Penpot, "selection" | "library">;
}

export const fakeImage = (id: string, mtype = "image/jpeg") => ({
  id,
  width: 640,
  height: 480,
  mtype,
  keepAspectRatio: true,
  data: async () => new TextEncoder().encode(`bytes of ${id}`),
});
