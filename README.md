<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" alt="penpotx logo" width="96" height="96">
  </picture>
</p>

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="brand/logo-dark.svg"><img src="brand/logo.svg" width="32" height="32" alt="" align="absmiddle"></picture> penpotx</h1>

Penpot plugins that turn designs into native UI code and connect Penpot to Claude.

- **Converters** — one Penpot plugin per target: Slint (`.slint`), SwiftUI, WinUI 3 XAML. Each exports the selection or a board as source files plus a report of what could not be converted exactly.
- **Claude plugin** — exports the Penpot file and the selection as a bundle for Claude Design, or sends the selected elements with a prompt to Claude and inserts the generated result as a new board.
- **CLI** — the same converters without a browser, reading `.penpot` files.
- **Desktop** — an optional Electron app that bundles the plugins and adds what a browser plugin cannot do: saving projects to disk, running local compilers to check generated code, storing the API key in the OS keychain.

Status: research done (see `research.md`); workspace scaffold done, converters not started.

## Development

```sh
mise install
pnpm install
pnpm check      # format check, lint, typecheck, tests
pnpm build
```

Load a plugin in Penpot: run `pnpm --filter @penpotx/plugin-hello build && pnpm --filter @penpotx/plugin-hello preview` (`plugin-claude` serves on port 4411), open the Plugin Manager (Ctrl+Alt+P, ⌘⌥P on macOS) and install `http://localhost:4410/manifest.json`. Chrome asks whether the Penpot site may access the local network; allow it, or the install fails with "The plugin doesn't exist or the URL is not correct".

Layout: `packages/ir` (the shared IR schema and `parseIr`), `packages/plugin-shell` (shared UI messaging, download helper, manifest schema, Vite configs), `apps/plugin-*` (one Penpot plugin each).

Documentation: `docs/Home.md` (an Obsidian vault rooted at the repository).

## Claude Code plugin

`apps/claude-code-plugin` is a Claude Code plugin whose `/penpotx:penpot [name or url ...]` skill opens Penpot, its docs, plugin hub and other Penpot pages in their own tabs of the Claude desktop app's built-in browser (usage and examples: `apps/claude-code-plugin/README.md`). Install it from this repository's marketplace:

```sh
claude plugin marketplace add /path/to/penpotx
claude plugin install penpotx@penpotx
```

## License

MIT, see `LICENSE`.
