import type { Token } from "@penpot/plugin-types";
import type { Design, DesignWarning } from "./types.ts";

export type Ir = Design["ir"];
export type Node = Ir["nodes"][number];
type AssetEntry = NonNullable<Ir["assets"]>[number];
type TokenSetEntry = NonNullable<Ir["tokenSets"]>[number];
type ComponentEntry = NonNullable<Ir["components"]>[number];

export type PendingAsset = AssetEntry & { owner: string; load: () => Promise<Uint8Array> };

/** What one walk over the shapes collects besides the nodes. */
export class Reader {
  readonly assets = new Map<string, PendingAsset>();
  readonly components = new Map<string, ComponentEntry>();
  readonly tokenSets: TokenSetEntry[] = [];
  readonly tokenNames = new Set<string>();
  readonly warnings: DesignWarning[] = [];
  nodes = 0;

  /** The warnings of one shape. */
  for(node: string): Warn {
    return (property, message) => {
      this.warnings.push({ node, property, message });
    };
  }
}

export type Warn = (property: string, message: string) => void;

const MAX_COORDINATE = 1_000_000;

/** A number inside the IR's bounds. Penpot gives text sizes as strings, and may give null. */
export function bounded(
  value: unknown,
  { min, max = MAX_COORDINATE, fallback }: { min: number; max?: number; fallback: number },
  property: string,
  warn: Warn,
): number {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) {
    warn(property, `${String(value)} is not a number; ${String(fallback)} is used`);
    return fallback;
  }
  const kept = Math.min(max, Math.max(min, number));
  if (kept !== number) warn(property, `${String(number)} is out of range; ${String(kept)} is used`);
  return kept;
}

export const coordinate = { min: -MAX_COORDINATE, fallback: 0 };
export const length = { min: 0, fallback: 0 };
export const unit = { min: 0, max: 1, fallback: 1 };

/** The value when the IR knows it, otherwise undefined, so the schema's default applies. */
export function known<T extends string>(
  value: unknown,
  values: readonly T[],
  property: string,
  warn: Warn,
): T | undefined {
  if (value === undefined || value === null) return undefined;
  const match = values.find((candidate) => candidate === value);
  if (match === undefined) warn(property, `${String(value)} is not supported`);
  return match;
}

export function capped<T>(items: readonly T[], max: number, property: string, warn: Warn): T[] {
  if (items.length > max) {
    warn(property, `Only the first ${String(max)} of ${String(items.length)} are kept`);
  }
  return items.slice(0, max);
}

const LABEL = 256;

export function label(value: string, property: string, warn: Warn): string {
  if (value.length > LABEL) warn(property, `Cut to ${String(LABEL)} characters`);
  return value.slice(0, LABEL);
}

const TOKEN_NAME = /^[^{}\p{Cc}]{1,256}$/u;
const TOKEN_TEXT = 4096;

const asText = (value: unknown): string =>
  typeof value === "string" ? value : JSON.stringify(value);

export function readTokenSets(
  sets: readonly { name: string; active: boolean; tokens: readonly Token[] }[],
  reader: Reader,
): void {
  for (const set of sets) {
    const warn = reader.for("");
    const tokens: TokenSetEntry["tokens"] = [];
    for (const token of set.tokens) {
      const value = asText(token.value);
      const resolved = token.resolvedValueString;
      if (
        !TOKEN_NAME.test(token.name) ||
        Math.max(value.length, resolved?.length ?? 0) > TOKEN_TEXT
      ) {
        warn(
          "tokens",
          `Token ${token.name.slice(0, LABEL)} is left out: its name or value is not valid`,
        );
        continue;
      }
      reader.tokenNames.add(token.name);
      tokens.push({
        name: token.name,
        type: token.type,
        value,
        ...(resolved === undefined || resolved === null ? {} : { resolved }),
        description: (token.description ?? "").slice(0, TOKEN_TEXT),
      });
    }
    reader.tokenSets.push({ name: label(set.name, "tokens", warn), active: set.active, tokens });
  }
}
