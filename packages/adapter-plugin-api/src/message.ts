import { parseIr, type IrDocument, type IrIssue } from "@penpotx/ir";
import { z } from "zod";
import type { DesignWarning } from "./types.ts";

export type ParsedDesign = {
  ir: IrDocument;
  /** The bytes of every entry of `ir.assets`, by asset id. */
  assets: ReadonlyMap<string, Uint8Array>;
  warnings: DesignWarning[];
};
export type ParsedDesignResult =
  | { success: true; data: ParsedDesign }
  | { success: false; issues: IrIssue[] };

const envelope = z.strictObject({
  type: z.literal("design"),
  design: z.strictObject({
    ir: z.unknown(),
    assets: z.array(z.strictObject({ id: z.string(), bytes: z.instanceof(Uint8Array) })).max(1000),
    warnings: z.array(
      z.strictObject({ node: z.string(), property: z.string(), message: z.string() }),
    ),
  }),
});

/**
 * Validates a message from the plugin code in the UI: the IR document passes `parseIr` and there
 * are bytes for exactly the assets it lists. SVG bytes are as Penpot exported them; sanitize them
 * before they are shown as markup or written back.
 */
export function parseDesignMessage(message: unknown): ParsedDesignResult {
  const outer = envelope.safeParse(message);
  if (!outer.success) {
    return {
      success: false,
      issues: outer.error.issues.map(({ path, message: text }) => ({ path, message: text })),
    };
  }
  const { ir, assets, warnings } = outer.data.design;
  const parsed = parseIr(ir);
  if (!parsed.success) return parsed;

  const bytes = new Map(assets.map((asset) => [asset.id, asset.bytes]));
  const listed = parsed.data.assets.map((asset) => asset.id);
  const missing = listed.find((id) => !bytes.has(id));
  if (missing !== undefined || bytes.size !== listed.length || assets.length !== listed.length) {
    const text = missing === undefined ? "Bytes without an asset" : `No bytes for asset ${missing}`;
    return { success: false, issues: [{ path: ["design", "assets"], message: text }] };
  }
  return { success: true, data: { ir: parsed.data, assets: bytes, warnings } };
}
