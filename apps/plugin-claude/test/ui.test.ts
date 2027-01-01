import { unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Bundle } from "../src/messages.ts";

const bundle: Bundle = {
  fileName: "Shop App",
  penpot: new Uint8Array([9]),
  images: [{ name: "Card", png: new Uint8Array([1]) }],
  html: "<div></div>",
  css: "div {}",
  tokenSets: [],
};

/** Runs the UI module against a fake page and returns the ways to drive it. */
async function loadUi({ createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:zip") } = {}) {
  const elements: Record<string, { textContent: string; value: string; disabled: boolean }> = {};
  let click = () => {};
  for (const id of ["#prompt", "#export", "#selection", "#status"]) {
    elements[id] = { textContent: "", value: "", disabled: false };
  }
  Object.assign(elements["#export"]!, {
    addEventListener: (_type: string, listener: () => void) => {
      click = listener;
    },
  });
  const link = { href: "", download: "", click: vi.fn() };
  const parent = { postMessage: vi.fn() };
  let listener: (event: unknown) => void = () => {};

  vi.stubGlobal("document", {
    querySelector: (selector: string) => elements[selector] ?? null,
    createElement: () => link,
  });
  vi.stubGlobal("window", {
    parent,
    addEventListener: (_type: string, added: typeof listener) => {
      listener = added;
    },
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => createObjectURL(blob as Blob));
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.resetModules();
  await import("../src/ui/main.ts");

  return {
    button: elements["#export"]!,
    selection: elements["#selection"]!,
    status: elements["#status"]!,
    link,
    createObjectURL,
    startExport: () => click(),
    deliver: (data: unknown) => listener({ source: parent, data }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("plugin-claude UI", () => {
  it("downloads the bundle and enables the button again", async () => {
    const ui = await loadUi();

    ui.startExport();
    expect(ui.button.disabled).toBe(true);
    expect(ui.status.textContent).toBe("Exporting…");
    ui.deliver({ type: "bundle", bundle });

    expect(ui.link.click).toHaveBeenCalledOnce();
    expect(ui.link.download).toBe("shop-app-claude-design.zip");
    const zip = new Uint8Array(await ui.createObjectURL.mock.calls[0]![0].arrayBuffer());
    expect(Object.keys(unzipSync(zip))).toContain("shop-app.penpot");
    expect(ui.status.textContent).toBe("Downloaded. Upload the ZIP's files to Claude Design.");
    expect(ui.button.disabled).toBe(false);
  });

  it("shows an error while the ZIP is built and lets the user export again", async () => {
    const ui = await loadUi();
    // JSON cannot hold a BigInt, so writing tokens.json throws.
    const token = { name: "a", type: "number", value: 1n, resolved: "1", description: "" };
    const broken = { ...bundle, tokenSets: [{ name: "core", active: true, tokens: [token] }] };

    ui.startExport();
    expect(() => ui.deliver({ type: "bundle", bundle: broken })).not.toThrow();

    expect(ui.status.textContent).toMatch(/^Export failed: .*BigInt/);
    expect(ui.button.disabled).toBe(false);

    ui.startExport();
    ui.deliver({ type: "bundle", bundle });
    expect(ui.status.textContent).toMatch(/^Downloaded/);
  });

  it("shows an error from the download and enables the button again", async () => {
    const ui = await loadUi({
      createObjectURL: vi.fn(() => {
        throw new Error("Out of memory");
      }),
    });

    ui.startExport();
    expect(() => ui.deliver({ type: "bundle", bundle })).not.toThrow();

    expect(ui.status.textContent).toBe("Export failed: Out of memory");
    expect(ui.button.disabled).toBe(false);
  });

  it.each([
    ["no bundle", undefined],
    ["no file", { ...bundle, penpot: undefined }],
    ["no file name", { ...bundle, fileName: undefined }],
    ["no images", { ...bundle, images: undefined }],
    ["an image without data", { ...bundle, images: [{ name: "Card" }] }],
    ["no markup", { ...bundle, html: undefined }],
    ["no styles", { ...bundle, css: undefined }],
    ["no token sets", { ...bundle, tokenSets: undefined }],
  ])("reports a bundle message with %s", async (_case, malformed) => {
    const ui = await loadUi();

    ui.startExport();
    expect(() => ui.deliver({ type: "bundle", bundle: malformed })).not.toThrow();

    expect(ui.link.click).not.toHaveBeenCalled();
    expect(ui.status.textContent).toBe("Export failed: The plugin sent an incomplete bundle.");
    expect(ui.button.disabled).toBe(false);
  });

  it("shows an error message from the plugin code, also without its text", async () => {
    const ui = await loadUi();

    ui.startExport();
    ui.deliver({ type: "error", message: "No file is open." });
    expect(ui.status.textContent).toBe("Export failed: No file is open.");

    ui.startExport();
    ui.deliver({ type: "error" });
    expect(ui.status.textContent).toBe("Export failed: Unknown error.");
    expect(ui.button.disabled).toBe(false);
  });

  it("shows the selection count and ignores a message without one", async () => {
    const ui = await loadUi();

    ui.deliver({ type: "selection", count: 2 });
    expect(ui.selection.textContent).toBe("Selected: 2");
    ui.deliver({ type: "selection" });
    ui.deliver({ type: "other" });
    expect(ui.selection.textContent).toBe("Selected: 2");

    ui.deliver({ type: "selection", count: 0 });
    expect(ui.selection.textContent).toMatch(/^Nothing selected/);
  });
});
