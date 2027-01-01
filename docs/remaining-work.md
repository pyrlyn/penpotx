---
title: Remaining work
tags:
  - penpotx
  - overview
---

# Remaining work

State as of 2026-12-31. The Penpot plugin shell, the design handoff plugin (T7) and the desktop
browser plugin (T9) are in the repository. The [[IR]] and its parser exist, but nothing produces
or reads the IR yet, so there is no code converter. There is no release. This note is the
overview; the task cards in [plan.md](../plan.md) stay the record of detail.

Priorities: P1 blocks a usable converter or a safe `main`, P2 is planned scope, P3 is polish.

## P1

- [ ] **Run the checks in CI.** `main` only has the Website workflow, so a pull request can break
      types, lint or tests unnoticed. Done when `pnpm check` and `pnpm build` run on every pull
      request and on `main`. Source:
      [[2026-12-27-review-notes|review notes (Dec 27)]], [[Build#Continuous integration]].
- [ ] **T3: Plugin API to IR adapter.** Turn a Penpot selection or board into IR plus assets. Done
      when fixture files produce IR that passes the schema, with snapshot tests. Every emitter
      needs it. Source: [plan.md](../plan.md).

## P2

- [ ] **T4, T5, T6: Slint, SwiftUI and WinUI 3 emitters.** One pure emitter per target with
      fidelity warnings and a thin plugin that downloads the result. Done when the snapshot tests
      and the per-target check of each card pass. Needs T3. Source: [plan.md](../plan.md),
      [[research]].
- [ ] **T10: serve the plugins locally and over https.** One command for `localhost`, and a
      public https address for the built plugins. Done when each manifest installs from both.
      Source: [plan.md](../plan.md).
- [ ] **T7 and T9: finish the verification steps.** The code and tests are in; the runs in Penpot
      and in the desktop app are not recorded. Done when the last plan step of both cards is
      recorded in [done.md](../done.md). Source: [plan.md](../plan.md).
- [ ] **Handoff plugin error handling.** A failure while the ZIP is built leaves the export button
      disabled. Done when the plugin shows the error and the button works again, with a test.
      Source: [[2026-12-27-review-notes|review notes (Dec 27)]].
- [ ] **T8: redesign from a prompt.** Insert a validated board generated from a prompt and an
      optional selection. Needs T3 for the selection. Source: [plan.md](../plan.md).

## P3

- [ ] **Refresh the notes.** [[Build]] and [[Overview]] list older tool and package versions than
      [mise.toml](../mise.toml) and [package.json](../package.json), and [[Build]] says that there
      is no workflow at all. Done when both notes match the files.

## Later

The command line tool for `.penpot` files, the desktop app, per-target validation in CI and the
live Slint preview are in [roadmap.md](../roadmap.md). They have no task cards yet.

## In progress

No pull requests are open. Dependency updates are tracked in [#12](https://github.com/pyrlyn/penpotx/issues/12).
