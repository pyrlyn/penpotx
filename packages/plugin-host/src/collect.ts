import { cp, readdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { manifestSchema } from "@penpotx/plugin-shell/manifest";

const PREFIX = "plugin-";

/**
 * Copies the build output of every `plugin-*` folder in `appsDir` to `<targetDir>/<name>/`, where
 * the name is the folder name without the prefix. Both hosts serve this tree, so a plugin has the
 * same path on each of them. Returns the names in alphabetical order.
 *
 * Replaces `targetDir`. Throws when a plugin is not built, before it touches that folder.
 */
export async function collectPlugins(appsDir: string, targetDir: string): Promise<string[]> {
  const folders = (await readdir(appsDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(PREFIX))
    .map((entry) => entry.name)
    .toSorted();
  if (folders.length === 0) throw new Error(`No ${PREFIX}* folder in ${appsDir}`);
  for (const folder of folders) await checkBuild(join(appsDir, folder));

  await rm(targetDir, { recursive: true, force: true });
  const names = folders.map((folder) => folder.slice(PREFIX.length));
  for (const [index, folder] of folders.entries()) {
    await cp(join(appsDir, folder, "dist"), join(targetDir, names[index]!), { recursive: true });
  }
  return names;
}

/** Checks that the manifest is there, is one Penpot accepts, and names files that were built. */
async function checkBuild(plugin: string): Promise<void> {
  const dist = join(plugin, "dist");
  const text = await readFile(join(dist, "manifest.json"), "utf8").catch((cause: unknown) => {
    throw new Error(`${plugin} is not built: run \`pnpm build\``, { cause });
  });
  const { code, icon } = manifestSchema.parse(JSON.parse(text));
  for (const file of [code, "index.html", ...(icon === undefined ? [] : [icon])]) {
    await stat(join(dist, file)).catch((cause: unknown) => {
      throw new Error(`${plugin} has no dist/${file}: run \`pnpm build\``, { cause });
    });
  }
}
