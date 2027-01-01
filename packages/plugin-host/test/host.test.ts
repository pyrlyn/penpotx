import { execFile } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { get as httpGet, type IncomingHttpHeaders } from "node:http";
import { get as httpsGet } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { manifestSchema } from "@penpotx/plugin-shell/manifest";
import { build, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localCertificate } from "../src/certificate.ts";
import { collectPlugins } from "../src/collect.ts";
import { servePlugins } from "../src/serve.ts";

const repository = fileURLToPath(new URL("../../..", import.meta.url));
const run = promisify(execFile);
const path = process.env.PATH ?? "";

/** Every plugin of the repository, built into `<work>/apps/<folder>/dist`. */
let work = "";
let apps = "";
let folders: string[] = [];
const servers: PreviewServer[] = [];

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), "penpotx-host-"));
  apps = join(work, "apps");
  const all = await readdir(join(repository, "apps"));
  folders = all.filter((name) => name.startsWith("plugin-"));
  for (const folder of folders) {
    const root = join(repository, "apps", folder);
    for (const config of ["vite.config.ts", "vite.plugin.config.ts"]) {
      await build({
        root,
        configFile: join(root, config),
        logLevel: "silent",
        build: { outDir: join(apps, folder, "dist") },
      });
    }
  }
});

afterAll(async () => {
  for (const server of servers) await server.close();
  await rm(work, { recursive: true, force: true });
});

/** A copy of the builds that a test may damage. */
async function brokenApps(name: string): Promise<string> {
  const copy = join(work, name);
  await cp(apps, copy, { recursive: true });
  return copy;
}

describe("collectPlugins", () => {
  it("gives every plugin of the repository a folder", async () => {
    const target = join(work, "collected");
    const names = await collectPlugins(apps, target);
    expect(names).toEqual(folders.map((folder) => folder.replace("plugin-", "")).toSorted());
    expect((await readdir(target)).toSorted()).toEqual(names);
  });

  it("removes what an earlier run left", async () => {
    const target = join(work, "stale");
    await mkdir(join(target, "removed-plugin"), { recursive: true });
    const names = await collectPlugins(apps, target);
    expect((await readdir(target)).toSorted()).toEqual(names);
  });

  it.each(["manifest.json", "plugin.js", "index.html"])(
    "refuses a plugin without %s and keeps the target",
    async (file) => {
      const copy = await brokenApps(`without-${file}`);
      await rm(join(copy, folders[0]!, "dist", file));
      const target = join(work, `kept-${file}`);
      await mkdir(join(target, "kept"), { recursive: true });
      await expect(collectPlugins(copy, target)).rejects.toThrow("pnpm build");
      expect(await readdir(target)).toEqual(["kept"]);
    },
  );

  it("refuses a manifest that Penpot would refuse", async () => {
    const copy = await brokenApps("bad-manifest");
    await writeFile(join(copy, folders[0]!, "dist/manifest.json"), '{"name":"x","version":2}');
    await expect(collectPlugins(copy, join(work, "unused"))).rejects.toThrow("permissions");
  });
});

interface Answer {
  status: number | undefined;
  headers: IncomingHttpHeaders;
  body: string;
}

function request(url: string, ca?: string): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const headers = { origin: "https://design.penpot.app" };
    const get = url.startsWith("https:") ? httpsGet : httpGet;
    get(url, { headers, ca }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => (body += chunk));
      response.on("end", () =>
        resolve({ status: response.statusCode, headers: response.headers, body }),
      );
    }).on("error", reject);
  });
}

/** Loads a plugin as Penpot does with a version 2 manifest: paths start at the manifest's folder. */
async function expectInstalls(manifestUrl: string, ca?: string): Promise<void> {
  const load = async (url: string) => {
    const answer = await request(url, ca);
    expect(answer.status, url).toBe(200);
    expect(answer.headers["access-control-allow-origin"], url).toBe("*");
    return answer.body;
  };
  const manifest = manifestSchema.parse(JSON.parse(await load(`${manifestUrl}?cache-bust=1`)));
  const base = new URL(".", manifestUrl);
  expect(await load(new URL(manifest.code, base).href)).toContain("penpot");
  const page = new URL("index.html", base);
  const scripts = [...(await load(page.href)).matchAll(/src="([^"]+)"/g)];
  expect(scripts.length).toBeGreaterThan(0);
  for (const [, source] of scripts) await load(new URL(source!, page).href);
}

async function start(root: string, certificate?: { cert: string; key: string }): Promise<string> {
  const server = await servePlugins({ root, port: 0, ...(certificate && { certificate }) });
  servers.push(server);
  return server.resolvedUrls!.local[0]!;
}

describe("servePlugins", () => {
  it("installs every plugin over http", async () => {
    const root = join(work, "http");
    const names = await collectPlugins(apps, root);
    const origin = await start(root);
    expect(origin).toMatch(/^http:\/\/localhost:\d+\/$/);
    for (const name of names) await expectInstalls(`${origin}${name}/manifest.json`);
  });

  it("installs every plugin from a folder inside a website", async () => {
    const site = join(work, "site");
    const names = await collectPlugins(apps, join(site, "plugins"));
    const origin = await start(site);
    for (const name of names) await expectInstalls(`${origin}plugins/${name}/manifest.json`);
  });

  it("answers 404 for what is not a plugin", async () => {
    const root = join(work, "missing");
    await collectPlugins(apps, root);
    const origin = await start(root);
    for (const url of ["", "nothing/manifest.json"]) {
      expect((await request(origin + url)).status).toBe(404);
    }
  });
});

/** Puts a program named `mkcert` into a folder; it signs with itself instead of an authority. */
async function standInForMkcert(): Promise<string> {
  const bin = join(work, "bin");
  await mkdir(bin, { recursive: true });
  const script = `#!/bin/sh
[ "$1 $3 $5" = "-cert-file -key-file localhost" ] || exit 1
exec openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=penpotx \\
  -addext subjectAltName=DNS:localhost -out "$2" -keyout "$4"
`;
  await writeFile(join(bin, "mkcert"), script);
  await chmod(join(bin, "mkcert"), 0o755);
  return bin;
}

describe("localCertificate", () => {
  it("lets every plugin install over https", async () => {
    const root = join(work, "https");
    const names = await collectPlugins(apps, root);
    process.env.PATH = `${await standInForMkcert()}:${path}`;
    const certificate = await localCertificate().finally(() => (process.env.PATH = path));
    const origin = await start(root, certificate);
    expect(origin).toMatch(/^https:\/\/localhost:\d+\/$/);
    for (const name of names) {
      await expectInstalls(`${origin}${name}/manifest.json`, certificate.cert);
    }
  });

  it("says what to do without mkcert", async () => {
    process.env.PATH = join(work, "no-programs-here");
    const certificate = localCertificate().finally(() => (process.env.PATH = path));
    await expect(certificate).rejects.toThrow("mkcert -install");
  });
});

describe("the command line", () => {
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

  it.each([[["serve", "--port", "0"]], [["serve", "extra"]], [["collect", "elsewhere"]], [[]]])(
    "refuses %j",
    async (args) => {
      await expect(run(process.execPath, [cli, ...args])).rejects.toMatchObject({ code: 1 });
    },
  );
});
