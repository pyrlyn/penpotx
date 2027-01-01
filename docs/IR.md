---
title: IR reference
aliases:
  - Intermediate representation
tags:
  - penpotx
  - reference
---

# IR reference

The intermediate representation (IR) is the document format that the adapters produce (today
[[Architecture#From Penpot shapes to the IR|the Plugin API adapter]]) and the planned emitters
consume ([[Architecture#Planned pipeline]]). It is defined in
[`packages/ir/src/schema.ts`](../packages/ir/src/schema.ts) as zod schemas; the TypeScript types
are inferred from them. This note summarizes the schema; the source file is authoritative.

## Document

`irDocument` is a strict object:

| Field | Content |
| --- | --- |
| `version` | The literal `1`. |
| `nodes` | 1 to 1000 top-level nodes. |
| `assets` | Image assets: `id`, `mediaType` (`image/png`, `image/jpeg`, `image/webp`, `image/svg+xml`), `width`, `height`. Default `[]`. |
| `tokenSets` | Design token sets: `name`, `active`, `tokens` (each with `name`, `type`, `value`, optional `resolved`, `description`). Default `[]`. |
| `components` | Components: `id`, `name`, library `path`, and `variant` property values. Default `[]`. |

## Nodes

`irNode` is a union discriminated by `kind`:

| `kind` | Extra fields |
| --- | --- |
| `board` | `children`, `clip` (default `true`), optional `layout`, `sizing` (`fix` or `auto` per axis), optional `radius`. |
| `group` | `children`. |
| `rect` | Optional `radius` (four corners). |
| `ellipse` | None. |
| `path` | `d` (SVG path data, relative to the node's top left corner), `fillRule`. |
| `text` | `runs` (styled text runs), `align`, `verticalAlign`, `growType`. |
| `image` | `asset` (an asset id), optional `radius`. |

Every node also has: `id`, `name`, `hidden`, `x`, `y`, `width`, `height` (position is relative to
the parent node), `rotation`, `opacity`, `blendMode`, optional `constraints`, optional
`layoutChild`, `fills`, `strokes`, `effects`, `tokens` and an optional `component` reference.

- **Paints** (`fills`, stroke paint, text run fills): `solid`, `linear-gradient`,
  `radial-gradient` or `image`. Colours are `#rrggbb`; opacity is a separate number from 0 to 1.
  Gradient points are relative to the shape's box. Fills and strokes keep Penpot's order.
- **Strokes**: a paint, `width`, `alignment` (`center`, `inner`, `outer`) and `style` (`solid`,
  `dotted`, `dashed`).
- **Effects**: `drop-shadow`, `inner-shadow`, `layer-blur`, `background-blur`.
- **Layout** (boards only): `flex` (direction, wrap, gaps, padding, justify and align settings)
  or `grid` (row and column tracks of type `flex`, `fixed`, `percent` or `auto`, gaps, padding,
  alignment).
- **Layout child**: how a node sits in a flex or grid parent: `absolute`, `zIndex`, horizontal
  and vertical sizing (`fix`, `auto`, `fill`), `alignSelf`, `margin`, min and max sizes, and a
  1-based grid `cell` with spans.
- **Text runs**: `text`, `fontFamily`, `fontWeight`, `fontStyle`, `fontSize`, `lineHeight` (a
  multiple of the font size), `letterSpacing`, `textTransform`, `textDecoration`, `fills`.
- **Tokens**: `tokens` maps a property name to a token name, for example
  `{ fill: "color.primary" }`, so an emitter can write a reference instead of the literal.

Most fields have defaults, so a document only needs to state what differs. The inferred type
`IrNodeInput` is the shape before defaults are applied and `IrNode` the shape after.

## Validation

The IR is designed to receive untrusted input (model output, `.penpot` file contents, plugin
messages), so the schema is restrictive:

- All objects are strict: an unknown key is an error.
- Numbers are bounded (coordinates within ±1 000 000, opacities within 0 to 1), and lists and
  strings have maximum lengths.
- Ids match `^[A-Za-z0-9_-]{1,64}$`.
- Path data may contain only SVG path command letters, digits, `e`/`E`, `.`, `,`, `+`, `-` and
  whitespace, so nothing else can travel into an emitter.

`parseIr(input)` in [`packages/ir/src/parse.ts`](../packages/ir/src/parse.ts) runs three steps
and returns `{ success: true, data }` or `{ success: false, issues }`, where each issue has a
`path` and a `message`:

1. A size check before zod walks the tree: at most 10 000 nodes and 64 levels of nesting
   (`IR_LIMITS`). This bounds the recursion on a hostile document.
2. Schema validation with `irDocument`.
3. Reference checks that a schema cannot express: node ids are unique, and every image asset,
   component and token reference resolves inside the document.

An example call is in [[Usage#Parsing an IR document]].
