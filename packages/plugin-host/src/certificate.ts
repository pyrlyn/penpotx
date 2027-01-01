import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

export interface Certificate {
  cert: string;
  key: string;
}

/**
 * A new certificate for `localhost`, signed by the local authority of mkcert. Browsers trust it
 * once the user has run `mkcert -install`; that changes the trust store of the system, so this
 * only says so and leaves the step to the user.
 */
export async function localCertificate(): Promise<Certificate> {
  const folder = await mkdtemp(join(tmpdir(), "penpotx-certificate-"));
  const cert = join(folder, "cert.pem");
  const key = join(folder, "key.pem");
  try {
    const hosts = ["localhost", "127.0.0.1", "::1"];
    const args = ["-cert-file", cert, "-key-file", key, ...hosts];
    await promisify(execFile)("mkcert", args).catch((cause: NodeJS.ErrnoException) => {
      if (cause.code !== "ENOENT") throw cause;
      const hint = "run `mise install`, then `mkcert -install` once";
      throw new Error(`--https needs mkcert: ${hint}`, { cause });
    });
    return { cert: await readFile(cert, "utf8"), key: await readFile(key, "utf8") };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
