import type { EmitResult, IrDocument, IrNode } from "@penpotx/ir";
import { hugs, isAbsolute, layoutElement, sizeStyle, type Child } from "./layout.ts";
import { Scope } from "./scope.ts";
import { boxElement, commonStyle, ellipseElement, imageElement, pathElement } from "./shape.ts";
import {
  comment,
  element,
  Names,
  number,
  printBody,
  px,
  type Element,
  type Property,
} from "./syntax.ts";
import { textElement } from "./text.ts";
import { printTokens } from "./tokens.ts";

type Parent = Extract<IrNode, { kind: "board" | "group" }>;

/** Names with a meaning in the generated file. */
const RESERVED = [
  "FlexboxLayout",
  "GridLayout",
  "HorizontalLayout",
  "Image",
  "Path",
  "Rectangle",
  "StyledText",
  "Text",
  "Tokens",
  "VerticalLayout",
];

class Emitter {
  readonly scope: Scope;
  readonly names = new Names(RESERVED);
  /** The components used so far, by the id in the document. */
  readonly components = new Map<string, { name: string; code: string }>();
  readonly #document: IrDocument;

  constructor(document: IrDocument) {
    this.#document = document;
    this.scope = new Scope(document);
  }

  /** The element of a node without its place in the parent. */
  draw(node: IrNode): Element {
    const drawn = this.#shape(node);
    drawn.style.push(...commonStyle(node, drawn.type, this.scope));
    const name = comment(node.name);
    const instance = this.#instance(node, drawn);
    return name === "" ? instance : { ...instance, comment: name };
  }

  #shape(node: IrNode): Element {
    const { scope } = this;
    switch (node.kind) {
      case "rect":
        return boxElement(node, { radius: node.radius }, scope);
      case "ellipse":
        return ellipseElement(node, scope);
      case "path":
        return pathElement(node, scope);
      case "image":
        return imageElement(node, scope);
      case "text":
        return textElement(node, scope);
      case "group":
        if (node.fills.length + node.strokes.length > 0) {
          scope.warn(node.id, "fills", "The fills and strokes of a group are left out");
        }
        return element(
          "Rectangle",
          [],
          node.children.map((child) => this.#free(child, node)),
        );
      case "board":
        return boxElement(
          node,
          { radius: node.radius, clip: node.clip, content: this.#content(node) },
          scope,
        );
    }
  }

  #content(board: Extract<IrNode, { kind: "board" }>): Element[] {
    if (!board.layout) return board.children.map((child) => this.#free(child, board));
    const flowing: Child[] = [];
    const absolute: Element[] = [];
    for (const node of board.children) {
      // An invisible element keeps its room in a layout of Slint, and has none in Penpot.
      if (node.hidden && !isAbsolute(node)) {
        this.scope.warn(node.id, "hidden", "A hidden layer in a layout is left out");
        continue;
      }
      if (isAbsolute(node)) absolute.push(this.#free(node, board));
      else flowing.push({ node, drawn: this.draw(node) });
    }
    const layout = flowing.length > 0 ? [layoutElement(board, flowing, this.scope)] : [];
    return [...layout, ...absolute];
  }

  /** A child with a position of its own. */
  #free(node: IrNode, parent: Parent): Element {
    const horizontal = this.#axis(node, parent, "x", "width");
    const vertical = this.#axis(node, parent, "y", "height");
    const size = sizeStyle(node, this.scope).filter(
      ([name]) => ![...horizontal, ...vertical].some(([side]) => side === name),
    );
    const zIndex = node.layoutChild?.zIndex ?? 0;
    const order: Property[] = zIndex === 0 ? [] : [["z", number(zIndex)]];
    return { ...this.draw(node), place: [...horizontal, ...vertical, ...size, ...order] };
  }

  /** The position, and for two constraints the size too, as a binding to the parent's size. */
  #axis(node: IrNode, parent: Parent, at: "x" | "y", size: "width" | "height"): Property[] {
    const [start, length, room] = [node[at], node[size], parent[size]];
    const constraint =
      parent.kind === "board"
        ? node.constraints?.[size === "width" ? "horizontal" : "vertical"]
        : undefined;
    const plus = (base: string, value: number) => {
      const shown = px(Math.abs(value));
      return shown === "0px" ? base : `${base} ${value < 0 ? "-" : "+"} ${shown}`;
    };
    const end = plus(`parent.${size} - self.${size}`, start + length - room);
    const hugged = hugs(node)[size === "width" ? "horizontal" : "vertical"];
    switch (constraint) {
      case "right":
      case "bottom":
        return [[at, end]];
      case "center": {
        const offset = start + length / 2 - room / 2;
        return [[at, plus(`(parent.${size} - self.${size}) / 2`, offset)]];
      }
      case "leftright":
      case "topbottom":
        if (hugged) return [[at, px(start)]];
        return [
          [at, px(start)],
          [size, plus(`parent.${size}`, length - room)],
        ];
      case "scale": {
        if (room === 0 || hugged) return [[at, px(start)]];
        return [
          [at, `parent.${size} * ${number(start)} / ${number(room)}`],
          [size, `parent.${size} * ${number(length)} / ${number(room)}`],
        ];
      }
      default:
        return [[at, px(start)]];
    }
  }

  /**
   * The first instance of a component defines it. An instance that looks different is written out,
   * because the document does not say what was changed in it.
   */
  #instance(node: IrNode, drawn: Element): Element {
    const component = this.#document.components.find(({ id }) => id === node.component);
    if (!component) return drawn;
    const body = printBody({ ...drawn, place: [] }, "    ");
    const known = this.components.get(component.id);
    const name =
      known?.name ??
      this.names.component(
        [component.path || component.name, ...Object.values(component.variant)].join(" "),
        "Component",
      );
    const code = `component ${name} inherits ${drawn.type} {\n${body}}\n`;
    if (!known) this.components.set(component.id, { name, code });
    if (known && known.code !== code) {
      const message = `The instance differs from the first ${name} and is written out`;
      this.scope.warn(node.id, "component", message);
      return drawn;
    }
    return element(name);
  }

  /** A node of the page: a component that an app can import. */
  root(node: IrNode): string {
    const drawn = { ...this.draw(node), place: sizeStyle(node, this.scope) };
    const name = this.names.component(node.name, "Design");
    const body = printBody(drawn, "    ");
    return `export component ${name} inherits ${drawn.type} {\n${body}}\n`;
  }
}

/**
 * Writes a validated document as one `.slint` file and the assets it loads. Every top-level node
 * becomes an exported component. What Slint cannot show is in `warnings`, by node and property.
 */
export function emitSlint(document: IrDocument): EmitResult {
  const emitter = new Emitter(document);
  const roots = document.nodes.map((node) => emitter.root(node));
  const { scope } = emitter;
  const fonts = [...scope.fonts]
    .toSorted((a, b) => (a < b ? -1 : 1))
    .map(comment)
    .join(", ");
  const head =
    "// Generated by penpotx from a Penpot design. Needs Slint 1.18 or later.\n" +
    (fonts && `// Fonts that the app has to provide: ${fonts}\n`);
  const components = [...emitter.components.values()].map(({ code }) => code);
  const parts = [head, printTokens(scope.tokens), ...components, ...roots];
  return {
    files: [
      { path: "design.slint", text: parts.filter((part) => part !== "").join("\n") },
      ...[...scope.assets].map(([asset, path]) => ({ path, asset })),
    ],
    warnings: scope.warnings,
  };
}
