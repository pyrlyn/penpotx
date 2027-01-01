// Builds the Penpot plugins and puts them next to the pages of the website, so that they install
// from a public https address. GitHub Pages serves one site per repository.
import { cpSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

/** Writes `<targetDir>/<name>/` for every plugin. The website has no page there itself. */
export function publishPlugins(repoDir, targetDir) {
  if (existsSync(targetDir)) {
    throw new Error(targetDir + " is a part of the website already: a docs page took its path");
  }
  const { packageManager } = JSON.parse(readFileSync(path.join(repoDir, "package.json"), "utf8"));
  const run = (command, ...args) => {
    const { status, error } = spawnSync(command, args, { cwd: repoDir, stdio: "inherit" });
    if (error) throw error;
    if (status !== 0) throw new Error([command, ...args].join(" ") + " failed");
  };
  // The website workflow sets up Node.js only.
  run("npx", "--yes", packageManager, "install", "--frozen-lockfile", "--ignore-scripts");
  run("npx", "--yes", packageManager, "build");
  run(process.execPath, "packages/plugin-host/src/cli.ts", "collect");
  cpSync(path.join(repoDir, "dist/plugins"), targetDir, { recursive: true });
}
