# penpotx — instructions for agents

**What.** A family of Penpot plugins that share one TypeScript core: code converters to Slint, SwiftUI and WinUI 3 XAML (one plugin per target), a Claude plugin (handoff to Claude Design, select + prompt → redesign through the Claude API), a headless CLI and an optional Electron desktop shell.

**Read first.** `plan.md`, `research.md`. Also `roadmap.md`, `ideas.md` (never implement), `done.md`. No unplanned work.

**Architecture.** Penpot shapes → shared IR → one pure emitter per target. Adapters into the IR: live Plugin API (runs in plugin code) and `.penpot` binfile v3 JSON (CLI). Emitters return files plus fidelity warnings; never drop a lossy property silently.

**Rules.**
- Pin `@penpot/plugin-types` 1.5.0 or later (first with design tokens).
- Plugin code is one self-contained bundle (SES, no DOM, no dynamic imports).
- Model output, plugin messages and `.penpot` files are untrusted: validate against the IR schema and sanitize SVG before writing back.
- Never copy code from GPL/AGPL sources (FigmaToCode, Slint `figma_import`, author-more/penpot-desktop); study only. MIT `figma-inspector` may be ported with attribution.
- Never put an Anthropic API key in plugin code or in a URL. Never automate claude.ai.
- Every emitter change ships with a snapshot test of generated output.

`AGENTS.md`/`CLAUDE.md` above this repo apply too; on conflict ask the creator.

## Documentation

Docs and specs are kept in Obsidian format. The repository root is the vault (`.obsidian/`);
notes live in `docs/` and start from `docs/Home.md`.

- Every note starts with YAML frontmatter: `title` and `tags` (the repository name plus the note
  type: `moc`, `overview`, `architecture`, `module`, `guide`, `reference`, `spec`, `research` or
  `adr`).
- Link notes with wiki-links (`[[Note]]`, `[[Note#Heading]]`, `[[Note|text]]`) and embed with
  `![[file]]`. Use Markdown links only for URLs and for source files and folders.
- Every new note is linked from `docs/Home.md` or from a note it links to. No orphan notes and no
  broken wiki-links.
- `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, the changelog and the plan files stay plain GitHub
  Markdown.
- A change that alters behavior a note describes updates that note in the same pull request.
