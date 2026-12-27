---
title: Review notes (Dec 27)
tags:
  - penpotx
  - research
---

# Review notes (Dec 27)

Third review pass on `main` at `01a67e0`: `packages/ir` (schema, parser, size and reference checks), `packages/plugin-shell` and both plugins. No bugs found.

## No CI at all

The repository has no `.github/workflows`, so a pull request runs no checks and the `pnpm check` gate (format, lint, typecheck, tests) runs only when someone remembers it. Merging also triggers nothing. Suggest adding the shared CI config like the other pyrlyn repositories.

## The export button can stay disabled

`apps/plugin-claude/src/ui/main.ts` disables the button on click and enables it again only in `finish()`. If `buildHandoffZip` or `downloadBytes` throws while handling the `bundle` message (for example when the browser cannot allocate the ZIP for a large file), the status stays "Exporting…" and the button stays disabled until the plugin is reopened. Suggest a `try`/`catch` around the `bundle` case that calls `finish` with the error.

## Plugin messages are used without a shape check

`onPluginMessage` in `packages/plugin-shell/src/ui.ts` says the payload is untrusted and that callers validate its shape, but `apps/plugin-claude/src/ui/main.ts` reads `message.bundle` and `message.count` directly. Only Penpot's parent frame can send, so this is not exploitable, but a `bundle` without `images` would throw inside the handler. Suggest a small guard per message type (or a zod schema, as `packages/ir` does).
