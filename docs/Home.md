---
title: penpotx documentation
tags:
  - penpotx
  - moc
---

# penpotx documentation

Map of the notes in this vault. The vault root is the repository root; notes live in `docs/`.

## Start here

- [[Overview]]: what penpotx is, what works today and what is planned.
- [[remaining-work|Remaining work]]: what is left to do, by priority, with links to the task cards.
- [[Usage]]: loading the Penpot plugins, exporting a Claude Design bundle, the Claude Code skill
  and the IR parser.

## How it is built

- [[Architecture]]: the two halves of a Penpot plugin, the handoff data flow and the planned
  converter pipeline.
- [[Modules]]: every workspace package and app, with entry points and dependencies.
- [[IR]]: reference for the intermediate representation and what `parseIr` checks.
- [[Build]]: toolchain, commands, tests and checks.

## Research

- [[research]]: the research report behind the design (Penpot Plugin API, per-target mapping
  tables, validation, Claude Design, desktop shell, licensing, open questions).

## Root files

These stay plain GitHub Markdown and are linked as files.

- [README](../README.md): short description, development commands, plugin install.
- [AGENTS.md](../AGENTS.md): rules for working in the repository.
- [plan.md](../plan.md): open tasks T3 to T10 with their acceptance conditions.
- [todo.md](../todo.md): the open task list.
- [done.md](../done.md): finished tasks T1 and T2 and what was checked.
- [roadmap.md](../roadmap.md): later work (CLI, desktop app, per-target validation, live preview).
- [ideas.md](../ideas.md): ideas that are not planned.
- [toolchain.md](../toolchain.md): programs and npm packages, with the reason for each.
- [Claude Code plugin README](../apps/claude-code-plugin/README.md): install and use of the
  `/penpotx:penpot` skill.
- [Brand README](../brand/README.md): logo files and usage rules.

## Reviews

- [[2026-12-27-review-notes|Review notes (Dec 27)]]: remarks from the third review pass.
