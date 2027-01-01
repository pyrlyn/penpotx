import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { localCertificate } from "./certificate.ts";
import { collectPlugins } from "./collect.ts";
import { servePlugins } from "./serve.ts";

const USAGE = `Usage:
  cli.ts serve [--https] [--port <number>]  serve the built plugins from localhost
  cli.ts collect                            copy the built plugins to dist/plugins`;

const repository = resolve(import.meta.dirname, "../../..");
const apps = join(repository, "apps");
/** Replaced on every run, so no option can name another folder. */
const root = join(repository, "dist/plugins");

async function serve(https: boolean, port: number): Promise<void> {
  const names = await collectPlugins(apps, root);
  const certificate = https ? await localCertificate() : undefined;
  await servePlugins({ root, port, ...(certificate && { certificate }) });
  console.log("Install a plugin in Penpot's Plugin Manager with its manifest URL:");
  const origin = `${https ? "https" : "http"}://localhost:${port}`;
  for (const name of names) console.log(`  ${origin}/${name}/manifest.json`);
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      https: { type: "boolean", default: false },
      port: { type: "string", default: "4400" },
    },
  });
  const [command, ...rest] = positionals;
  const port = Number(values.port);
  if (command === "serve" && rest.length === 0) {
    if (!Number.isInteger(port) || port < 1 || port > 65_535) {
      throw new Error(`--port: ${values.port} is not a port`);
    }
    await serve(values.https, port);
  } else if (command === "collect" && rest.length === 0) {
    const names = await collectPlugins(apps, root);
    console.log(`Copied ${names.length} plugins to ${root}: ${names.join(", ")}`);
  } else {
    throw new Error(USAGE);
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
