import { afterEach, describe, expect, it, vi } from "vitest";

type Handler = (message: unknown) => void;

async function loadPlugin(path: string) {
  let handler: Handler = () => {};
  const sendMessage = vi.fn();
  vi.stubGlobal("penpot", {
    ui: {
      open: vi.fn(),
      sendMessage,
      onMessage: (callback: Handler) => {
        handler = callback;
      },
    },
    on: vi.fn(),
    selection: [],
    currentFile: null,
  });
  vi.resetModules();
  await import(path);
  return { deliver: (message: unknown) => handler(message), sendMessage };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each([
  ["plugin-hello", "../src/plugin.ts"],
  ["plugin-claude", "../../plugin-claude/src/plugin.ts"],
])("%s plugin code", (_name, path) => {
  it.each([null, undefined, "ready", 7])("ignores a malformed UI message %j", async (message) => {
    const plugin = await loadPlugin(path);
    expect(() => plugin.deliver(message)).not.toThrow();
  });

  it("still answers a ready message", async () => {
    const plugin = await loadPlugin(path);
    plugin.deliver({ type: "ready" });
    expect(plugin.sendMessage).toHaveBeenCalled();
  });
});
