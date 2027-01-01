# Project Website

Static GitHub Pages site for this project, built in the Pyrlyn visual system (`pyrlyn/brand`) and wired directly to the Obsidian documentation vault in `../docs/`.

## Build locally

Requires Node.js 22.18 or later. The build also builds the Penpot plugins and puts them under
`plugins/`, so it downloads pnpm and the packages of the workspace:

```bash
node website/build.mjs
```

Output is written to `website/dist/`. Preview locally:

```bash
python3 -m http.server -d website/dist 4321
```
