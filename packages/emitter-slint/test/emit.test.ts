import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type { IrDocument, IrNodeInput } from "@penpotx/ir";
import { describe, expect, it } from "vitest";
import { emitSlint } from "../src/index.ts";
import { fixtures, withNodes } from "./fixtures.ts";

/** Opt-in: the path of `slint-viewer` 1.18 or later. */
const viewer = process.env["SLINT_VIEWER"];

function code(document: IrDocument): string {
  const file = emitSlint(document).files[0]!;
  if (!("text" in file)) throw new Error("the first file has no code");
  return file.text;
}

const rect = (style: object): IrDocument =>
  withNodes({
    id: "box",
    kind: "rect",
    x: 0,
    y: 0,
    width: 200,
    height: 100,
    ...style,
  } as IrNodeInput);

describe.each(Object.entries(fixtures))("the %s fixture", (name, document) => {
  const { files, warnings } = emitSlint(document);

  it("has the code of the snapshot", async () => {
    await expect(code(document)).toMatchFileSnapshot(`snapshots/${name}.slint`);
  });

  it("has the warnings of the snapshot", async () => {
    const lines = warnings.map(
      ({ node, property, message }) => `${node} ${property}: ${message}\n`,
    );
    await expect(lines.join("")).toMatchFileSnapshot(`snapshots/${name}.warnings.txt`);
  });

  it("lists each asset that the code loads", () => {
    const loaded = [...code(document).matchAll(/@image-url\("([^"]+)"\)/g)].map(([, path]) => path);
    expect(files.slice(1).map(({ path }) => path)).toEqual([...new Set(loaded)]);
  });

  it.skipIf(viewer === undefined)("compiles without a diagnostic", async () => {
    const folder = await mkdtemp(join(tmpdir(), "penpotx-slint-"));
    try {
      for (const file of files) {
        const path = join(folder, file.path);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, "text" in file ? file.text : PIXEL);
      }
      const check = promisify(execFile)(viewer!, ["--check", join(folder, "design.slint")]);
      expect(await check).toEqual({ stdout: "", stderr: "" });
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==",
  "base64",
);

describe("gradients", () => {
  const gradient = (start: object, end: object, offsets: number[]) =>
    code(
      rect({
        fills: [
          {
            type: "linear-gradient",
            start,
            end,
            stops: offsets.map((offset, index) => ({
              color: index === 0 ? "#000000" : "#ffffff",
              offset,
            })),
          },
        ],
      }),
    );

  it("keeps one from edge to edge", () => {
    expect(gradient({ x: 0, y: 0.5 }, { x: 1, y: 0.5 }, [0, 1])).toContain(
      "@linear-gradient(90deg, #000000 0%, #ffffff 100%)",
    );
    expect(gradient({ x: 0.5, y: 1 }, { x: 0.5, y: 0 }, [0, 1])).toContain("(0deg, #000000 0%");
  });

  it("stretches a diagonal with the box, as Penpot does", () => {
    // The corners keep the first and the last colour: 200 wide and 100 high gives atan(200 / 100).
    expect(gradient({ x: 0, y: 0 }, { x: 1, y: 1 }, [0, 1])).toContain(
      "(153.435deg, #000000 0%, #ffffff 100%)",
    );
  });

  it("moves the stops of a short one and cuts a long one at the edges", () => {
    expect(gradient({ x: 0.25, y: 0 }, { x: 0.75, y: 0 }, [0, 1])).toContain(
      "#000000 25%, #ffffff 75%",
    );
    expect(gradient({ x: -1, y: 0 }, { x: 1, y: 0 }, [0, 1])).toContain("#808080 0%, #ffffff 100%");
  });

  it("is one colour without a length", () => {
    expect(gradient({ x: 0, y: 0 }, { x: 0, y: 0 }, [0, 1])).toContain("background: #ffffff;");
  });
});

describe("untrusted text", () => {
  it("never ends a string or a comment", () => {
    const hostile = '"; } export global X { \\{evil()} */ //\n\u2028`';
    const text = code(
      withNodes({
        id: "t",
        kind: "text",
        name: hostile,
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        runs: [{ text: hostile, fontFamily: hostile, fontSize: 10 }],
      }),
    );
    expect(text).toContain(
      String.raw`text: "\"; } export global X { \\{evil()} */ //\n\u{2028}` + '`";',
    );
    expect(text.split("\n").filter((line) => line.includes("evil"))).toHaveLength(3);
  });
});

it("writes the same code for the same document", () => {
  const document = fixtures["shapes"]!;
  expect(emitSlint(document)).toEqual(emitSlint(document));
});
