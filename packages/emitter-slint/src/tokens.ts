import type { IrDocument } from "@penpotx/ir";
import { color, hex } from "./color.ts";
import type { Scope } from "./scope.ts";
import { Names, number, px, string } from "./syntax.ts";

type Token = IrDocument["tokenSets"][number]["tokens"][number];
type SlintType = "color" | "length" | "float" | "int" | "string";

interface Entry {
  property: string;
  type: SlintType;
  value: string;
}

/** The tokens of the active sets that Slint has a type for, by name. */
export type TokenTable = ReadonlyMap<string, Entry>;

const numeric = (text: string, unit: string): number | undefined => {
  const match = new RegExp(`^(-?\\d+(?:\\.\\d+)?)${unit}$`).exec(text.trim());
  return match ? Number(match[1]) : undefined;
};

function translate({ type }: Token, value: string): Omit<Entry, "property"> | undefined {
  const written = (slint: SlintType, text: string | undefined) =>
    text === undefined ? undefined : { type: slint, value: text };
  const as = (slint: SlintType, amount: number | undefined, print: (amount: number) => string) =>
    written(slint, amount === undefined ? undefined : print(amount));
  switch (type) {
    case "color":
      return written("color", hex(value));
    case "dimension":
    case "borderRadius":
    case "borderWidth":
    case "sizing":
    case "spacing":
    case "fontSizes":
    case "letterSpacing":
      return as("length", numeric(value, "(?:px)?"), px);
    case "number":
      return as("float", numeric(value, ""), number);
    case "opacity": {
      const percent = numeric(value, "%");
      return as("float", percent === undefined ? numeric(value, "") : percent / 100, number);
    }
    case "fontWeights":
      return as("int", numeric(value, ""), (weight) => number(Math.round(weight)));
    case "fontFamilies":
      return written("string", string(value));
    default:
      return undefined;
  }
}

/** Reads the active sets. A later set overrides an earlier one, as in Penpot. */
export function readTokens(sets: IrDocument["tokenSets"], scope: Scope): TokenTable {
  const names = new Names();
  const table = new Map<string, Entry>();
  for (const set of sets.filter(({ active }) => active)) {
    for (const token of set.tokens) {
      const entry = translate(token, token.resolved ?? token.value);
      if (entry === undefined) {
        scope.warn("", "tokens", `Token ${token.name} has no counterpart; its value is used`);
        table.delete(token.name);
        continue;
      }
      const property = table.get(token.name)?.property ?? names.property(token.name, "token");
      table.set(token.name, { property, ...entry });
    }
  }
  return table;
}

export function printTokens(table: TokenTable): string {
  if (table.size === 0) return "";
  const lines = [...table.values()].map(
    ({ property, type, value }) => `    out property <${type}> ${property}: ${value};\n`,
  );
  return `export global Tokens {\n${lines.join("")}}\n`;
}

type Styled = { id: string; tokens: Record<string, string> };

/**
 * `literal`, or a reference to the token that the node applies to `property`. A token whose value
 * is not what the node shows keeps the literal, because a reference would change the look.
 */
export function tokenOr(node: Styled, property: string, literal: string, scope: Scope): string {
  const name = Object.hasOwn(node.tokens, property) ? node.tokens[property] : undefined;
  const entry = name === undefined ? undefined : scope.tokens.get(name);
  if (entry === undefined) return literal;
  if (entry.value === literal) return `Tokens.${entry.property}`;
  scope.warn(
    node.id,
    property,
    `Token ${name!} has another value than the layer; the value is used`,
  );
  return literal;
}

/** A solid colour, or the token of it with the opacity of the paint. */
export function colorTokenOr(
  node: Styled,
  property: string,
  paint: { color: string; opacity: number },
  scope: Scope,
): string {
  const literal = color(paint.color, 1);
  const reference = tokenOr(node, property, literal, scope);
  if (reference === literal) return color(paint.color, paint.opacity);
  return paint.opacity === 1 ? reference : `${reference}.with-alpha(${number(paint.opacity)})`;
}
