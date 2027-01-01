---
title: Architecture
tags:
  - penpotx
  - architecture
---

# Architecture

## The two halves of a Penpot plugin

Every plugin in `apps/plugin-*` is built as two separate outputs, because Penpot runs them in
two different places ([[research]] describes the platform rules in detail):

- **Plugin code** (`src/plugin.ts` → `dist/plugin.js`). Penpot evaluates it as one script in an
  SES compartment that has the `penpot` global but no DOM. It must be a single self-contained
  file with no `import`, `export` or split chunks, so it is built as an IIFE library
  (`pluginCodeConfig` in [`packages/plugin-shell/src/vite.ts`](../packages/plugin-shell/src/vite.ts)).
  It is typechecked without DOM types (`tsconfig.plugin.json` in each app).
- **UI** (`index.html` + `src/ui/main.ts` → `dist/index.html` and assets). An iframe served from
  the plugin's own host. It has the DOM, `Blob` and downloads, but no `penpot` object. Its build
  uses relative asset URLs and its preview server sends CORS headers, because Penpot fetches the
  manifest and code cross-origin (`pluginUiConfig`).

The halves exchange messages. Plugin code calls `penpot.ui.sendMessage` and `penpot.ui.onMessage`;
the UI uses `sendToPlugin` and `onPluginMessage` from
[`packages/plugin-shell/src/ui.ts`](../packages/plugin-shell/src/ui.ts). `onPluginMessage` drops
any message whose `event.source` is not `window.parent`, so other frames and extensions cannot
post into the plugin UI. Each app declares its message types in `src/messages.ts`
(`ToUi`, `ToPlugin`), imported by both halves.

`public/manifest.json` (manifest version 2) names `plugin.js` as the code and lists the
permissions. Each app has a test that validates its manifest against `manifestSchema` in
[`packages/plugin-shell/src/manifest.ts`](../packages/plugin-shell/src/manifest.ts).

## Data flow of the Claude Design handoff

`apps/plugin-claude` is the only plugin that moves design data today.

```mermaid
sequenceDiagram
    participant UI as UI iframe (src/ui/main.ts)
    participant Code as Plugin code (src/plugin.ts)
    participant Penpot as Penpot Plugin API
    UI->>Code: { type: "ready" }
    Code->>UI: { type: "selection", count }
    Note over Code,Penpot: also sent on every "selectionchange"
    UI->>Code: { type: "export" }
    Code->>Penpot: collectBundle (src/collect.ts)
    Penpot-->>Code: .penpot file, PNGs, HTML, CSS, token sets
    Code->>UI: { type: "bundle", bundle } or { type: "error", message }
    UI->>UI: buildHandoffZip (src/ui/bundle.ts), downloadBytes
```

1. `collectBundle` reads everything from Penpot in plugin code: the file exported with
   `currentFile.export("penpot", "merge")` (linked libraries folded in), each selected shape as a
   PNG at scale 2 (one export at a time), `generateMarkup` and `generateStyle` for the selection,
   and the local token sets. With an empty selection the HTML and CSS are empty strings.
2. The bundle, including its `Uint8Array` values, is sent to the UI with `penpot.ui.sendMessage`.
   The UI checks the fields of every message (`parseToUi`) before it uses them.
3. The UI builds the ZIP with fflate and downloads it. File and shape names come from the Penpot
   file and are treated as untrusted: `safeName` reduces each to one path segment of letters,
   digits and hyphens, capped at 60 characters, and shape images are numbered so names stay
   unique. An error in the bundle, the ZIP or the download is shown in the panel, and the export
   button works again.

The ZIP is uploaded to Claude Design by hand. The plugin does not talk to claude.ai or to the
Claude API.

## The IR

[`packages/ir`](../packages/ir) defines the intermediate representation that the planned
adapters and emitters meet at, as zod schemas with inferred TypeScript types, and `parseIr`,
which validates untrusted input into an IR document. See [[IR]].

The IR records design intent (explicit flex and grid layout, sizing, token and component
references) instead of how one target renders it; [[research]] gives the reasoning.

## From Penpot shapes to the IR

[`packages/adapter-plugin-api`](../packages/adapter-plugin-api) turns the selection, or shapes
passed to it such as one board, into an IR document. No plugin uses it yet; the emitter plugins
will.

```mermaid
sequenceDiagram
    participant Code as Plugin code
    participant Penpot as Penpot Plugin API
    participant UI as UI iframe
    Code->>Penpot: readDesign(penpot)
    Penpot-->>Code: shapes, token sets, components
    Code->>Penpot: ImageData.data() and shape.export(), one at a time
    Penpot-->>Code: image and SVG bytes
    Code->>UI: sendDesign: { type: "design", design: { ir, assets, warnings } }
    UI->>UI: parseDesignMessage (parseIr, and bytes for every asset)
```

- The adapter has no runtime dependency, so the plugin code stays small. Validation with zod runs
  in the UI, in `parseDesignMessage`, because the message is untrusted there anyway.
- Child positions are relative to the parent; path data is moved from page coordinates to the
  node. A text is split into runs by halving every range that answers `"mixed"`.
- Image fills keep their original bytes. A raw SVG shape is exported as SVG and an old image shape
  as a PNG at scale 2; such a node has the outer box of the render and no styles of its own.
- What the IR cannot carry becomes a warning with the shape id and the property: masks, stroke
  caps, stroke widths per side, mirroring, text direction, mixed paragraph alignment, tokens that
  are not in the file, and values outside the IR's limits. Hidden shadows and blurs change
  nothing on screen and are left out without a warning. Prototype interactions, guides and export
  presets are not read.

## From the IR to Slint

[`packages/emitter-slint`](../packages/emitter-slint) turns a validated document into one
`design.slint` and a list of the assets it loads. It is a pure function: no files, no clock.

- Every top-level node becomes an exported component. Tokens become the global `Tokens`, and a
  layer refers to one only if the token has the value that the layer shows.
- The first instance of a component defines a Slint component. An instance that looks different is
  written out, because the IR does not say what was changed in it.
- A flex board becomes a `HorizontalLayout` or `VerticalLayout`, and a `FlexboxLayout` if it wraps
  or runs backwards. A grid becomes a `GridLayout`; a child that does not fill its cell gets a
  rectangle around it, so that it keeps its size and alignment.
- A board without a layout places its children by `x` and `y`. Constraints become bindings to the
  size of the parent.
- More than one fill or stroke becomes a stack of rectangles. A linear gradient is converted from
  Penpot's stretched unit square to the angle and the stops that Slint uses, without a loss.
- A text with several styles becomes a `StyledText` if only weight, slant, colour or decoration
  differ. Otherwise the whole text takes the style of its longest run.
- What Slint cannot show becomes a warning with the node and the property: dashed strokes, blurs,
  blend modes, elliptical gradients, second shadows, percent and automatic grid tracks, and others.
  The test snapshots list them.
- Names and texts come from the Penpot file. They are escaped, so that none can end a string, a
  comment or a Markdown marker.

## Planned pipeline

The following is the design in [AGENTS.md](../AGENTS.md), [plan.md](../plan.md) and [[research]].
The IR, the Plugin API adapter and the Slint emitter exist in code.

```mermaid
flowchart LR
    api["Penpot Plugin API<br/>(plugin code, T3)"] --> ir["Shared IR<br/>packages/ir"]
    binfile[".penpot binfile v3 JSON<br/>(CLI, roadmap)"] --> ir
    model["Claude API output<br/>(T8)"] --> ir
    ir --> slint["Slint emitter (T4)"]
    ir --> swiftui["SwiftUI emitter (T5)"]
    ir --> winui["WinUI 3 XAML emitter (T6)"]
    ir --> board["New Penpot board (T8)"]
```

Design rules that the repository already fixes for this pipeline ([AGENTS.md](../AGENTS.md)):

- Emitters are pure and return files plus fidelity warnings. A lossy property is never dropped
  silently, and every emitter change ships with a snapshot test of generated output.
- Model output, plugin messages and `.penpot` files are untrusted. They are validated against
  the IR schema, and SVG is sanitized before anything is written back to Penpot.
- An Anthropic API key never goes into plugin code or a URL, and claude.ai is never automated.
- Code is never copied from GPL or AGPL sources; [[research]] lists which projects may be
  ported and which may only be studied.
