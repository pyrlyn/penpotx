/** One element of a `.slint` file. */
export interface Element {
  type: string;
  /** The name of the layer, written above the element. */
  comment?: string;
  /** Where the element goes in its parent and how large it is. Differs between two instances. */
  place: Property[];
  /** What the element looks like. */
  style: Property[];
  children: Element[];
}

export type Property = readonly [name: string, value: string];

export function element(type: string, style: Property[] = [], children: Element[] = []): Element {
  return { type, place: [], style, children };
}

/** At most three decimals and never an exponent, which Slint does not read. */
export function number(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded === 0 ? 0 : rounded);
}

export const px = (value: number): string => `${number(value)}px`;

/** A string literal. The text comes from the design, so nothing in it may end the literal. */
export function string(text: string): string {
  const escaped = text
    .replace(/[\\"]/g, "\\$&")
    .replace(/\n/g, "\\n")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, (char) => `\\u{${char.codePointAt(0)!.toString(16)}}`);
  return `"${escaped}"`;
}

/** The text of a comment, on one line. */
export const comment = (text: string): string =>
  text
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ")
    .trim()
    .slice(0, 80);

/** The code between the braces of an element. */
export function printBody(
  { place, style, children }: Pick<Element, "place" | "style" | "children">,
  indent: string,
): string {
  return [
    ...[...place, ...style].map(([name, value]) => `${indent}${name}: ${value};\n`),
    ...children.map((child) => printElement(child, indent)),
  ].join("");
}

export function printElement(item: Element, indent: string): string {
  const name = comment(item.comment ?? "");
  const body = printBody(item, `${indent}    `);
  return `${name && `${indent}// ${name}\n`}${indent}${item.type} {${body && `\n${body}${indent}`}}\n`;
}

/** Hands out identifiers that are not used yet. */
export class Names {
  readonly #used: Set<string>;

  constructor(reserved: Iterable<string> = []) {
    this.#used = new Set(reserved);
  }

  /** `text` in PascalCase: a component. */
  component(text: string, fallback: string): string {
    return this.#unique(
      words(text)
        .map((word) => word[0]!.toUpperCase() + word.slice(1))
        .join(""),
      fallback,
    );
  }

  /** `text` in kebab-case: a property. */
  property(text: string, fallback: string): string {
    return this.#unique(words(text).join("-").toLowerCase(), fallback, "-");
  }

  #unique(name: string, fallback: string, separator = ""): string {
    const base = /^[A-Za-z]/.test(name) ? name : fallback + separator + name;
    let unique = base;
    for (let n = 2; this.#used.has(unique); n += 1) unique = `${base}${separator}${String(n)}`;
    this.#used.add(unique);
    return unique;
  }
}

/** Identifiers are ASCII; letters with accents lose them and other scripts are left out. */
const words = (text: string): string[] =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .match(/[A-Za-z0-9]+/g) ?? [];
