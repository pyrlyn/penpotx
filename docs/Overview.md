---
title: Overview
tags:
  - penpotx
  - overview
---

# Overview

penpotx is a pnpm workspace of [Penpot](https://penpot.app/) plugins and tooling written in
TypeScript. Its goal, stated in the [README](../README.md) and [plan.md](../plan.md), is a family
of Penpot plugins that share one core: code converters to Slint, SwiftUI and WinUI 3 XAML, and a
Claude plugin that hands a design over to Claude Design or asks the Claude API for a redesign.

It is for designers and developers who work in Penpot and want native UI code or a Claude
handoff from their designs. All packages are private workspace packages (`"private": true`);
nothing is published to npm. The license is MIT.

## Current state

What exists in the repository today:

| Part | Path | State |
| --- | --- | --- |
| Shared IR schema and `parseIr` | [`packages/ir`](../packages/ir) | Done (task T2). See [[IR]]. |
| Plugin shell: UI messaging, download helper, manifest schema, Vite configs | [`packages/plugin-shell`](../packages/plugin-shell) | Done (task T1). |
| One command to serve the plugins locally, and their copy on the website | [`packages/plugin-host`](../packages/plugin-host) | Code and tests are in the repository; [plan.md](../plan.md) lists task T10 as in progress. |
| Empty plugin that proves the shell loads in Penpot | [`apps/plugin-hello`](../apps/plugin-hello) | Done (task T1). |
| Claude Design handoff plugin (ZIP export) | [`apps/plugin-claude`](../apps/plugin-claude) | Code and tests are in the repository; [plan.md](../plan.md) lists task T7 as in progress. |
| Claude Code plugin with the `/penpotx:penpot` skill | [`apps/claude-code-plugin`](../apps/claude-code-plugin) | Code and tests are in the repository; [plan.md](../plan.md) lists task T9 as in progress. |

What is planned and has no code yet ([plan.md](../plan.md), [roadmap.md](../roadmap.md)):

- T3: the adapter from the live Penpot Plugin API to the IR.
- T4, T5, T6: the plugin of the Slint emitter, and the SwiftUI and WinUI 3 XAML emitters with
  their plugins.
- T8: redesign with Claude through the Claude Messages API, with output constrained to the IR
  schema.
- Roadmap: a `.penpot` binfile adapter and CLI, an Electron desktop app, per-target validation in
  CI, and a live Slint preview.

> [!note]
> No converter can be installed yet. [`packages/emitter-slint`](../packages/emitter-slint) writes
> Slint code, but no plugin uses it. Nothing produces SwiftUI or XAML output, and
> nothing calls the Claude API. The IR package is used only by its own tests so far.

## Relation to other projects

- The plugins run inside Penpot and are typed against `@penpot/plugin-types` 1.5.0, the first
  version with design tokens ([AGENTS.md](../AGENTS.md), [[research]]).
- [roadmap.md](../roadmap.md) and [ideas.md](../ideas.md) name the slint-bindings project (its
  `slintx` compiler) as a dependency of the planned live Slint preview. There is no code
  dependency on it today.
- `renovate.json` extends the shared Renovate configuration of the `pyrlyn/.github` repository.

## Where to go next

- [[Usage]] to try the plugins.
- [[Architecture]] and [[Modules]] to read the code.
- [[Build]] to set up the toolchain and run the checks.
