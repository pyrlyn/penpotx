# Toolchain

## Programs

| Program | How to install | Why here | Source |
| --- | --- | --- | --- |
| mise | brew, then `mise install` | Pinned tool versions (`mise.toml`) | https://github.com/jdx/mise |
| Node.js | mise | Runs the build, tests and tools | https://github.com/nodejs/node |
| pnpm | mise | Package manager and workspace runner | https://github.com/pnpm/pnpm |
| mkcert | mise, then `mkcert -install` once | Locally trusted certificate for `pnpm serve --https` | https://github.com/FiloSottile/mkcert |
| slint-viewer | [Slint releases](https://github.com/slint-ui/slint/releases), 1.18 or later | Optional: compiles the generated Slint code in the tests (`SLINT_VIEWER`) | https://github.com/slint-ui/slint |

## npm

| Package | Where | Source | Why here |
| --- | --- | --- | --- |
| typescript | local (root) | https://github.com/microsoft/typescript-go | Type checking |
| vite | local (root) | https://github.com/vitejs/vite | Builds plugin UI pages and the single-file plugin code; preview server with CORS |
| vitest | local (root) | https://github.com/vitest-dev/vitest | Tests |
| oxlint | local (root) | https://github.com/oxc-project/oxc | Lint |
| oxfmt | local (root) | https://github.com/oxc-project/oxc | Formatting |
| @types/node | local (root) | https://github.com/DefinitelyTyped/DefinitelyTyped | Node types for configs and tests |
| zod | local (`packages/plugin-shell`, `packages/ir`) | https://github.com/colinhacks/zod | Manifest and IR schemas; the same library Penpot validates manifests with |
| @penpot/plugin-types | local (`apps/plugin-hello`) | https://github.com/penpot/penpot/tree/develop/plugins | Types of the Penpot Plugin API (`next` tag, first with design tokens) |
| fflate | local (`apps/plugin-claude`) | https://github.com/101arrowz/fflate | Builds the Claude Design handoff ZIP in the plugin UI |
