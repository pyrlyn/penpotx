import type { EmitWarning, IrDocument } from "@penpotx/ir";
import { readTokens, type TokenTable } from "./tokens.ts";

const EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
} as const;

/** What the whole document shares: the warnings, the tokens, and the assets and fonts in use. */
export class Scope {
  readonly warnings: EmitWarning[] = [];
  readonly tokens: TokenTable;
  /** Path of every asset the code loads, by asset id. */
  readonly assets = new Map<string, string>();
  readonly fonts = new Set<string>();
  readonly #document: IrDocument;

  constructor(document: IrDocument) {
    this.#document = document;
    this.tokens = readTokens(document.tokenSets, this);
  }

  /** Reports the same loss of one property of a node once. */
  warn(node: string, property: string, message: string): void {
    const known = this.warnings.some(
      (other) => other.node === node && other.property === property && other.message === message,
    );
    if (!known) this.warnings.push({ node, property, message });
  }

  image(id: string): string {
    const asset = this.#document.assets.find((item) => item.id === id);
    if (!asset) throw new Error(`No asset ${id}: parse the document with parseIr first`);
    const path = `assets/${id}.${EXTENSIONS[asset.mediaType]}`;
    this.assets.set(id, path);
    return `@image-url("${path}")`;
  }
}
