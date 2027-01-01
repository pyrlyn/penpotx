import type { Bundle, ToUi } from "../messages.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Checks the fields the ZIP is built from. Tokens are only written out as JSON, so any will do. */
function isBundle(value: unknown): value is Bundle {
  return (
    isRecord(value) &&
    typeof value.fileName === "string" &&
    value.penpot instanceof Uint8Array &&
    Array.isArray(value.images) &&
    value.images.every(
      (image) =>
        isRecord(image) && typeof image.name === "string" && image.png instanceof Uint8Array,
    ) &&
    typeof value.html === "string" &&
    typeof value.css === "string" &&
    Array.isArray(value.tokenSets)
  );
}

/**
 * Reads an untrusted message from the plugin code. A malformed answer to an export becomes an
 * error message, so the UI never waits for it; any other malformed message is `undefined`.
 */
export function parseToUi(message: unknown): ToUi | undefined {
  if (!isRecord(message)) return undefined;
  const { type } = message;
  if (type === "selection" && Number.isInteger(message.count)) {
    return { type, count: message.count as number };
  }
  if (type === "bundle") {
    return isBundle(message.bundle)
      ? { type, bundle: message.bundle }
      : { type: "error", message: "The plugin sent an incomplete bundle." };
  }
  if (type === "error") {
    return {
      type,
      message: typeof message.message === "string" ? message.message : "Unknown error.",
    };
  }
  return undefined;
}
