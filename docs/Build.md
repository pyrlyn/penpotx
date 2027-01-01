---
title: Build and test
tags:
  - penpotx
  - guide
---

# Build and test

## Toolchain

Versions are pinned in [`mise.toml`](../mise.toml) and the root
[`package.json`](../package.json). [toolchain.md](../toolchain.md) explains why each tool is
there.

| Tool | Version | Pinned in |
| --- | --- | --- |
| mise | 2026.12.15 or later | `mise.toml` (`min_version`) |
| Node.js | 26.15.1 | `mise.toml` (`engines.node` in `package.json` requires 26.12.0 or later) |
| pnpm | 12.15.0 | `mise.toml`, `packageManager` in `package.json` |
| TypeScript | 7.1.2 | root `package.json` |
| Vite | 8.4.5 | root `package.json` |
| Vitest | 5.0.5 | root `package.json` |
| oxlint | 1.99.0 | root `package.json` |
| oxfmt | 0.84.0 | root `package.json` |

`mise.toml` also installs two automation CLIs for driving Penpot and the plugins in a real
browser or app: `agent-browser` 0.45.1 and `agent-device` 0.22.8.

## Setup

```sh
mise install
pnpm install
```

## Commands

All of these are scripts in the root [`package.json`](../package.json), run from the repository
root.

| Command | What it does |
| --- | --- |
| `pnpm check` | `fmt:check`, `lint`, `typecheck` and `test`, in that order. |
| `pnpm build` | `pnpm -r build`: builds every package that has a `build` script (the two Penpot plugins). |
| `pnpm serve` | Builds the plugins and serves all of them from `http://localhost:4400`; with `--https` over https. |
| `pnpm fmt` | Formats `**/*.{ts,json,html}` with oxfmt. |
| `pnpm fmt:check` | Checks formatting without writing. |
| `pnpm lint` | `oxlint --deny-warnings`. |
| `pnpm typecheck` | `pnpm -r typecheck`: runs `tsc` in every package. |
| `pnpm test` | `vitest run` over the whole workspace. |

Notes:

- TypeScript only typechecks (`noEmit` in [`tsconfig.base.json`](../tsconfig.base.json)); Vite
  produces the build output.
- Each Penpot plugin is typechecked twice: `tsconfig.json` for the UI and tests with DOM types,
  and `tsconfig.plugin.json` for the plugin code without DOM types.
- A plugin build runs Vite twice: `vite build` for the UI page (it empties `dist/` first), then
  `vite build -c vite.plugin.config.ts` for `dist/plugin.js`.
- Markdown files are not formatted or linted by these commands.

## Building and serving one plugin

```sh
pnpm --filter @penpotx/plugin-hello build
pnpm --filter @penpotx/plugin-hello preview
```

`preview` serves `dist/` with CORS headers on a fixed port: 4410 for `plugin-hello`, 4411 for
`plugin-claude`. To serve all plugins at once see [[Usage#Installing a plugin in Penpot]].

## Publishing the plugins

The website workflow publishes the plugins. `node website/build.mjs` builds the pages, and
[`website/plugins.mjs`](../website/plugins.mjs) then builds the plugins and copies them to
`website/dist/plugins/<name>/`. The build stops if a page of the website already has that path. A
push to `main` that changes a plugin, a package or the website deploys all of it.

## Tests

Tests live in each package's `test/` folder and run with Vitest from the root. What they cover
is listed per module in [[Modules]].

One group of tests is opt-in because it needs the network: with `PENPOTX_NETWORK=1`,
[`apps/claude-code-plugin/test/plugin.test.ts`](../apps/claude-code-plugin/test/plugin.test.ts)
also requests every Penpot page URL named by the skill and expects a status below 400.

Another group needs a program: with `SLINT_VIEWER=/path/to/slint-viewer`,
[`packages/emitter-slint/test/emit.test.ts`](../packages/emitter-slint/test/emit.test.ts) also
compiles every generated file with `slint-viewer --check` and expects no diagnostic. Use version
1.18 or later from the [Slint releases](https://github.com/slint-ui/slint/releases).

## Continuous integration

[`ci.yml`](../.github/workflows/ci.yml) runs on every push to `main` and on pull requests:

- `check` installs Node.js and pnpm with the versions in [`mise.toml`](../mise.toml), then runs
  `pnpm install --frozen-lockfile`, `pnpm check` and `pnpm build`.
- `workflows` checks that the committed workflows are what [`ci/cue`](../ci/cue) generates.

A pull request starts CI once, when it is opened or marked ready for review. Drafts and later
pushes start nothing: comment `/ci` on the pull request to run CI for its last commit.

`ci.yml` and `ci-command.yml` are generated with [pyrlyn/ci](https://github.com/pyrlyn/ci). Edit
[`ci/cue/ci.cue`](../ci/cue/ci.cue), never the YAML, then run `bash ci/cue/gen.sh` (it needs mise).
`website.yml` is written by hand.

[roadmap.md](../roadmap.md) plans per-target validation in CI once the emitters exist.
Dependency updates come from Renovate ([`renovate.json`](../renovate.json)).
