import { IR_LIMITS } from "@penpotx/ir";
import { describe, expect, it, vi } from "vitest";
import { MAX_DEPTH, MAX_NODES, readDesign, sendDesign, type Design } from "../src/index.ts";
import { parseDesignMessage, type ParsedDesign } from "../src/message.ts";
import { fakeImage, fakePenpot, type FakeFile, type FakeShape } from "./fake.ts";
import { gallery } from "./fixtures/gallery.ts";
import { loginCard } from "./fixtures/login-card.ts";

const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

/** The whole way: read, send, cross the message boundary as a structured clone, validate. */
async function roundTrip(file: FakeFile): Promise<ParsedDesign> {
  const sendMessage = vi.fn();
  sendDesign({ sendMessage }, await readDesign(fakePenpot(file)));
  const result = parseDesignMessage(structuredClone(sendMessage.mock.calls[0]![0]));
  if (!result.success) throw new Error(JSON.stringify(result.issues));
  return result.data;
}

const rect = (own: Partial<FakeShape> = {}): FakeShape => ({
  type: "rectangle",
  name: "Box",
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  ...own,
});

describe("readDesign", () => {
  it.each([
    ["login card", loginCard],
    ["gallery", gallery],
  ])("reads the %s into a valid document", async (_name, file) => {
    const { ir, warnings } = await roundTrip(file);

    expect(ir).toMatchSnapshot("ir");
    expect(warnings).toMatchSnapshot("warnings");
  });

  it("exports the bytes of raw SVG shapes and of each image once", async () => {
    const card = await roundTrip(loginCard);
    expect(card.ir.assets.map(({ mediaType }) => mediaType)).toEqual(["image/svg+xml"]);
    expect([...card.assets.values()].map(text)).toEqual(["svg of Logo"]);

    const { ir, assets } = await roundTrip(gallery);
    expect(ir.assets).toEqual([
      {
        id: "a0000000-0000-4000-8000-000000000001",
        mediaType: "image/jpeg",
        width: 640,
        height: 480,
      },
    ]);
    expect([...assets.values()].map(text)).toEqual([
      "bytes of a0000000-0000-4000-8000-000000000001",
    ]);
  });

  it("renders an old image shape as a PNG at twice its size", async () => {
    const { ir, assets } = await roundTrip({ shapes: [rect({ type: "image", name: "Old" })] });

    expect(ir.assets[0]).toMatchObject({ mediaType: "image/png", width: 20, height: 20 });
    expect([...assets.values()].map(text)).toEqual(["png of Old"]);
  });

  it("reads the given board instead of the selection, in page coordinates", async () => {
    const api = fakePenpot(loginCard);
    const [card] = api.selection;
    const inner = (card as unknown as { children: typeof api.selection }).children[1]!;

    const { ir } = await readDesign(api, [inner]);

    expect(ir.nodes.map(({ name, x, y }) => ({ name, x, y }))).toEqual([
      { name: "Button", x: 124, y: 112 },
    ]);
  });

  it("does not repeat a shape selected together with its board", async () => {
    const api = fakePenpot(loginCard);
    const [card] = api.selection;
    const inner = (card as unknown as { children: typeof api.selection }).children[1]!;

    const { ir } = await readDesign(api, [inner, card!]);

    expect(ir.nodes.map(({ name }) => name)).toEqual(["Login card"]);
  });

  it("splits text at every style change and nowhere else", async () => {
    const styles = Array.from({ length: 40 }, (_, index) => ({
      text: "ab",
      fontSize: String(10 + Math.floor(index / 3)),
    }));
    const label = rect({ type: "text", growType: "fixed", verticalAlign: "top", runs: styles });

    const { ir } = await roundTrip({ shapes: [label] });

    const [node] = ir.nodes;
    if (node?.kind !== "text") throw new Error("not a text");
    expect(node.runs.map((run) => [run.text.length, run.fontSize])).toEqual(
      Array.from({ length: 14 }, (_, index) => [index === 13 ? 2 : 6, 10 + index]),
    );
  });

  it("says what it leaves out or changes", async () => {
    const { ir, warnings } = await roundTrip({
      tokenSets: [
        { name: "s", active: false, tokens: [{ name: "{bad}", type: "color", value: "" }] },
      ],
      shapes: [
        rect({
          flipX: true,
          opacity: 1.5,
          fills: [{ fillColor: "red" }, { fillImage: fakeImage("gif", "image/gif") }],
          strokes: [
            {
              strokeColor: "#000000",
              strokeStyle: "mixed",
              strokeWidthType: "multiple",
              strokeWidth: 1,
              strokeWidthTop: 3,
            },
            { strokeColor: "#000000", strokeStyle: "none" },
          ],
        }),
        rect({
          type: "text",
          runs: [
            { text: "a\n", align: "right" },
            { text: "b", align: "left" },
          ],
          direction: "rtl",
          growType: "fixed",
        }),
        rect({ type: "text", runs: [] }),
      ],
    });

    expect(ir.nodes).toHaveLength(2);
    expect(ir.nodes[0]).toMatchObject({ opacity: 1, fills: [], strokes: [{ width: 3 }] });
    expect(ir.nodes[1]).toMatchObject({ align: "right" });
    expect(warnings.map(({ property }) => property)).toEqual([
      "tokens",
      "flip",
      "opacity",
      "fills",
      "fills",
      "strokes",
      "strokes",
      "align",
      "direction",
      "characters",
    ]);
  });

  it("rejects an empty selection, a failed export and a tree parseIr would refuse", async () => {
    await expect(readDesign(fakePenpot({ shapes: [] }))).rejects.toThrow("Nothing is selected");

    const failing = fakePenpot({ shapes: [rect({ type: "svg-raw", name: "Logo" })] });
    failing.selection[0]!.export = () => Promise.reject(new Error("no renderer"));
    await expect(readDesign(failing)).rejects.toThrow('Could not export the image of "Logo"');

    expect({ maxNodes: MAX_NODES, maxDepth: MAX_DEPTH }).toEqual(IR_LIMITS);
    let deep = rect();
    for (let level = 0; level < MAX_DEPTH; level += 1) {
      deep = rect({ type: "group", children: [deep] });
    }
    await expect(readDesign(fakePenpot({ shapes: [deep] }))).rejects.toThrow("deeper than 64");
    const row = rect({ type: "group", children: Array.from({ length: 1000 }, () => rect()) });
    const many = Array.from({ length: 10 }, () => row);
    await expect(readDesign(fakePenpot({ shapes: many }))).rejects.toThrow("more than 10000");
  });
});

describe("parseDesignMessage", () => {
  const message = async (change: (design: Design) => void) => {
    const design = await readDesign(fakePenpot(loginCard));
    change(design);
    return parseDesignMessage({ type: "design", design });
  };

  it("refuses an invalid document and assets that do not match it", async () => {
    expect(parseDesignMessage(null).success).toBe(false);
    expect((await message(() => undefined)).success).toBe(true);
    expect((await message(({ ir }) => void (ir.nodes[0]!.id = "a b"))).success).toBe(false);
    expect((await message(({ assets }) => void assets.pop())).success).toBe(false);
    expect((await message(({ assets }) => void assets.push(assets[0]!))).success).toBe(false);
    expect((await message(({ assets }) => void (assets[0]!.id = "other"))).success).toBe(false);
  });
});
