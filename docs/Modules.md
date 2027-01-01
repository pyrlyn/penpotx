---
title: Modules
tags:
  - penpotx
  - module
---

# Modules

The workspace ([`pnpm-workspace.yaml`](../pnpm-workspace.yaml)) has two groups: `packages/*`
(shared libraries) and `apps/*` (one Penpot plugin or tool each). Packages export their
TypeScript sources directly (`exports` points at `src/*.ts`); there is no library build step.

```mermaid
flowchart TD
    hello["apps/plugin-hello"] --> shell["packages/plugin-shell"]
    claude["apps/plugin-claude"] --> shell
    host["packages/plugin-host"] --> shell
    claude --> fflate["fflate"]
    shell --> zod["zod"]
    ir["packages/ir"] --> zod
    adapter["packages/adapter-plugin-api"] --> ir
    adapter --> zod
    slint["packages/emitter-slint"] --> ir
    ccp["apps/claude-code-plugin"]
```

## packages/ir (`@penpotx/ir`)

The shared intermediate representation. Reference: [[IR]].

- Entry point: [`src/index.ts`](../packages/ir/src/index.ts), which re-exports the two files
  below.
- [`src/schema.ts`](../packages/ir/src/schema.ts): zod schemas (`irDocument`, `irNode`, `paint`,
  `stroke`, `effect`, `layout`, `textRun`, `token`, `component` and others) and the inferred
  types `IrDocument`, `IrNode`, `IrNodeInput`, `IrPaint`, `IrLayout`, `IrTextRun`.
- [`src/parse.ts`](../packages/ir/src/parse.ts): `parseIr(input)`, `IR_LIMITS`, and the result
  types `IrParseResult` and `IrIssue`.
- Tests: [`test/parse.test.ts`](../packages/ir/test/parse.test.ts) with two hand-written
  fixtures in [`test/fixtures`](../packages/ir/test/fixtures) (a flex login card and a grid
  gallery).
- Depends on: `zod`.
- Used by: `packages/adapter-plugin-api`.

## packages/adapter-plugin-api (`@penpotx/adapter-plugin-api`)

Reads Penpot shapes through the Plugin API into an IR document. Data flow and rules:
[[Architecture#From Penpot shapes to the IR]]. It has two entry points:

| Import | Runs in | Contents |
| --- | --- | --- |
| `@penpotx/adapter-plugin-api` | Plugin code | `readDesign(api, shapes?)`, `sendDesign(ui, design)` and the types `Design`, `DesignAsset`, `DesignWarning`, `DesignMessage`. Imports only types, so it adds no dependency to the bundle. |
| `@penpotx/adapter-plugin-api/message` | UI | `parseDesignMessage(message)`: validates the message, the IR document and the asset bytes. |

- Sources: [`src/design.ts`](../packages/adapter-plugin-api/src/design.ts) walks the shapes;
  `style.ts`, `layout.ts`, `text.ts`, `path.ts` and `reader.ts` read one part each.
- A plugin needs the permissions `content:read` and `library:read`.
- Tests: [`test/`](../packages/adapter-plugin-api/test) reads two fixture files (a flex login card
  and a grid gallery) from a structural fake of the API and snapshots the validated IR and the
  warnings.
- Depends on: `@penpotx/ir`, `zod`; `@penpot/plugin-types` for types.

## packages/emitter-slint (`@penpotx/emitter-slint`)

Writes an IR document as Slint code. What becomes what: [[Architecture#From the IR to Slint]].

- Entry point: `emitSlint(document)` returns an `EmitResult`, the type in `@penpotx/ir` that every
  emitter returns: files (code, or the id of the asset whose bytes go there) and warnings.
- Sources: [`src/index.ts`](../packages/emitter-slint/src/index.ts) walks the nodes; `layout.ts`,
  `shape.ts`, `text.ts`, `paint.ts` and `tokens.ts` write one part each; `syntax.ts` prints
  elements, literals and names.
- Tests: [`test/`](../packages/emitter-slint/test) compares the code and the warnings of five
  documents with files in `test/snapshots`, and checks gradients and hostile names. An opt-in test
  compiles the code ([[Build#Tests]]).
- Depends on: `@penpotx/ir`.

## packages/plugin-shell (`@penpotx/plugin-shell`)

What every Penpot plugin in the workspace shares. It has three entry points:

| Import | File | Contents |
| --- | --- | --- |
| `@penpotx/plugin-shell/ui` | [`src/ui.ts`](../packages/plugin-shell/src/ui.ts) | `onPluginMessage` (accepts messages only from `window.parent`, returns an unsubscribe function), `sendToPlugin`, `downloadBytes` (saves bytes as a file; needs the `allow:downloads` permission). |
| `@penpotx/plugin-shell/manifest` | [`src/manifest.ts`](../packages/plugin-shell/src/manifest.ts) | `manifestSchema` and the `Manifest` type: Penpot's version 2 manifest with the permissions that exist in a released Penpot. |
| `@penpotx/plugin-shell/vite` | [`src/vite.ts`](../packages/plugin-shell/src/vite.ts) | `pluginUiConfig({ port })` for the UI page and preview server, `pluginCodeConfig(entry)` for the single-file plugin code. |

- Tests: [`test/`](../packages/plugin-shell/test) covers the message source check and
  unsubscribe, the download helper, the manifest schema, and a real Vite build asserting that
  `plugin.js` is the only output and contains no `import` or `export`.
- Depends on: `zod`; `vite` as a peer dependency.

## packages/plugin-host (`@penpotx/plugin-host`)

Serves the built plugins, from `localhost` or as a part of the website.

- [`src/cli.ts`](../packages/plugin-host/src/cli.ts): `serve [--https] [--port <number>]`, behind
  `pnpm serve`, and `collect <folder>`, used by the website build.
- [`src/collect.ts`](../packages/plugin-host/src/collect.ts): `collectPlugins` copies the build of
  every `apps/plugin-*` to one folder each, after it has checked the manifest and its files.
- [`src/serve.ts`](../packages/plugin-host/src/serve.ts): `servePlugins` starts Vite's preview
  server on that folder, with CORS headers.
- [`src/certificate.ts`](../packages/plugin-host/src/certificate.ts): `localCertificate` asks
  mkcert for a certificate for `localhost`.
- Tests: [`test/host.test.ts`](../packages/plugin-host/test/host.test.ts) builds every plugin and
  loads it over http, over https and from a folder inside a website, as Penpot does. It makes its
  https certificate with `openssl`.
- Depends on: `@penpotx/plugin-shell`; `vite` as a peer dependency.

## apps/plugin-hello (`@penpotx/plugin-hello`)

An empty plugin that checks the shell builds and loads in Penpot.

- [`src/plugin.ts`](../apps/plugin-hello/src/plugin.ts): opens the UI (280 × 160) and sends the
  selection count when the UI reports ready and on every `selectionchange`.
- [`src/ui/main.ts`](../apps/plugin-hello/src/ui/main.ts): shows `Selected: <count>`.
- [`public/manifest.json`](../apps/plugin-hello/public/manifest.json): permission `content:read`.
- Preview port: 4410.
- Depends on: `@penpotx/plugin-shell`; `@penpot/plugin-types` for types.

## apps/plugin-claude (`@penpotx/plugin-claude`)

The Claude Design handoff plugin. It exports a ZIP for manual upload to Claude Design. Data flow:
[[Architecture#Data flow of the Claude Design handoff]].

- [`src/plugin.ts`](../apps/plugin-claude/src/plugin.ts): opens the UI (320 × 360), reports the
  selection count, and answers an `export` request with a `bundle` or an `error` message.
- [`src/collect.ts`](../apps/plugin-claude/src/collect.ts): `collectBundle(api)` reads the file,
  selection images, markup, styles and token sets from the Plugin API. It takes the API as an
  argument (`CollectApi`), so tests pass a fake.
- [`src/messages.ts`](../apps/plugin-claude/src/messages.ts): the `Bundle` type and the `ToUi`
  and `ToPlugin` messages.
- [`src/ui/bundle.ts`](../apps/plugin-claude/src/ui/bundle.ts): `safeName`, `handoffZipName`,
  `handoffFiles`, `buildHandoffZip`.
- [`src/ui/receive.ts`](../apps/plugin-claude/src/ui/receive.ts): `parseToUi` checks the fields
  of a message from the plugin code before the UI uses them.
- [`src/ui/main.ts`](../apps/plugin-claude/src/ui/main.ts): the prompt field, the export button
  and status output. Every end of an export, failed or not, enables the button again.
- [`public/manifest.json`](../apps/plugin-claude/public/manifest.json): permissions
  `content:read`, `library:read`, `allow:downloads`.
- Preview port: 4411.
- Tests: [`test/`](../apps/plugin-claude/test) covers the ZIP entries and name sanitizing,
  `collectBundle` against a fake API, the UI against a fake page (a download, a failing ZIP or
  download, malformed messages), and the manifest.
- Depends on: `@penpotx/plugin-shell`, `fflate`; `@penpot/plugin-types` for types.

## apps/claude-code-plugin (`@penpotx/claude-code-plugin`)

A Claude Code plugin, not a Penpot plugin. Its `/penpotx:penpot` skill opens Penpot and related
Penpot pages in the Claude desktop app's built-in browser. Usage:
[Claude Code plugin README](../apps/claude-code-plugin/README.md).

- [`.claude-plugin/plugin.json`](../apps/claude-code-plugin/.claude-plugin/plugin.json): the
  plugin manifest (name `penpotx`).
- [`skills/penpot/SKILL.md`](../apps/claude-code-plugin/skills/penpot/SKILL.md): the skill
  itself. It is program input read by Claude Code, not a documentation note.
- [`.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json) at the repository
  root lists the plugin, so the repository works as a plugin marketplace.
- Tests: [`test/plugin.test.ts`](../apps/claude-code-plugin/test/plugin.test.ts) checks the
  manifest, the marketplace entry, the skill front matter, that the README lists the same page
  names as the skill, and that the skill keeps its user-protection rules. The test parses
  `SKILL.md` and the plugin `README.md`, so edits to either must keep it passing.
- No runtime dependencies.

## Other folders

- [`brand/`](../brand): logo and icon files (SVG and PNG) with usage rules in
  [brand/README.md](../brand/README.md).
- `.agents/skills/` and `.claude/skills/`: third-party agent skills for browser and device
  automation, vendored as files. [`skills-lock.json`](../skills-lock.json) records sources and
  hashes. They are not part of the documentation vault.
