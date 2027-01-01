---
title: Usage
tags:
  - penpotx
  - guide
---

# Usage

Nothing is published yet: the plugins are built from this repository and served locally. Set up
the toolchain first ([[Build]]).

## Loading a plugin in Penpot

1. Build and serve the plugin:

   ```sh
   pnpm --filter @penpotx/plugin-hello build
   pnpm --filter @penpotx/plugin-hello preview
   ```

   For the Claude plugin use `@penpotx/plugin-claude` in both commands.
2. In Penpot open the Plugin Manager (Ctrl+Alt+P, ⌘⌥P on macOS).
3. Install the manifest URL: `http://localhost:4410/manifest.json` for `plugin-hello`,
   `http://localhost:4411/manifest.json` for `plugin-claude`.

> [!warning]
> Chrome asks whether the Penpot site may access the local network. Allow it, or the install
> fails with "The plugin doesn't exist or the URL is not correct". The Claude desktop app's
> built-in browser blocks requests from a Penpot site to local addresses, so plugins served from
> `localhost` cannot be installed there ([done.md](../done.md), [plan.md](../plan.md) T10).

## plugin-hello

Shows "penpotx plugin shell is loaded." and the number of selected shapes. It exists to prove
that a plugin built on the shell loads in Penpot.

## plugin-claude: Claude Design handoff

1. Optionally select the shapes to hand over. The panel shows the selection count, or says that
   the bundle will carry the whole file only.
2. Type a prompt (optional).
3. Press the export button. The plugin downloads `<file name>-claude-design.zip`. If it fails, the
   panel shows "Export failed:" with the reason and the button can be pressed again.
4. Upload the files in the ZIP to a Claude Design project by hand and use `prompt.md` as the
   request. The plugin does not contact Claude.

Contents of the ZIP (built in
[`apps/plugin-claude/src/ui/bundle.ts`](../apps/plugin-claude/src/ui/bundle.ts)):

| Entry | Content | Present when |
| --- | --- | --- |
| `README.md` | What the bundle is and the list of its files. | Always. |
| `prompt.md` | The prompt text. | The prompt is not empty. |
| `<file name>.penpot` | The Penpot file with linked libraries merged in. | Always. |
| `selection/NN-<shape name>.png` | Each selected shape rendered at 2x. | Shapes are selected. |
| `selection.html`, `selection.css` | Markup and styles Penpot generates for the selection. | Shapes are selected. |
| `tokens.json` | The file's local token sets. | The file has token sets. |

File and shape names are reduced to lowercase letters, digits and hyphens, at most 60
characters.

## Claude Code plugin: `/penpotx:penpot`

Install it from this repository's marketplace:

```sh
claude plugin marketplace add /path/to/penpotx
claude plugin install penpotx@penpotx
```

The skill `/penpotx:penpot [name or url ...]` opens Penpot, its docs, the plugin hub and other
Penpot pages in their own tabs of the Claude desktop app's built-in browser. The page names, the
examples and what the skill refuses to do are in the
[Claude Code plugin README](../apps/claude-code-plugin/README.md).

## Parsing an IR document

`@penpotx/ir` is a private workspace package; inside the workspace it is imported by name.
`parseIr` validates untrusted input and returns the document with defaults filled in, or a list
of issues ([[IR#Validation]]). The tests in
[`packages/ir/test/parse.test.ts`](../packages/ir/test/parse.test.ts) handle the result the same way:

```ts
import { parseIr } from "@penpotx/ir";

const result = parseIr({
  version: 1,
  nodes: [{ id: "box", kind: "rect", x: 0, y: 0, width: 10, height: 10 }],
});

if (result.success) {
  console.log(result.data.nodes[0]?.kind);
} else {
  for (const issue of result.issues) {
    console.log(`${issue.path.join(".")}: ${issue.message}`);
  }
}
```

Larger examples are the fixtures in [`packages/ir/test/fixtures`](../packages/ir/test/fixtures).

## Configuration

There is no configuration file. The only settings are the preview ports, fixed in each plugin's
`vite.config.ts`.
