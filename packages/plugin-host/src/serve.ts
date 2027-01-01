import { dirname, resolve } from "node:path";
import { preview, type PreviewServer } from "vite";
import type { Certificate } from "./certificate.ts";

export interface ServeOptions {
  /** The folder that `collectPlugins` filled. */
  root: string;
  port: number;
  /** Serves over https when given. */
  certificate?: Certificate;
}

/**
 * Serves the collected plugins on `localhost` only. Like the preview server of one plugin it
 * sends CORS headers, because Penpot fetches the manifest and the code from its own origin.
 */
export function servePlugins({ root, port, certificate }: ServeOptions): Promise<PreviewServer> {
  return preview({
    configFile: false,
    // Vite warns when the output folder is the root itself.
    root: dirname(resolve(root)),
    build: { outDir: resolve(root) },
    preview: {
      host: "localhost",
      port,
      strictPort: true,
      cors: true,
      ...(certificate && { https: certificate }),
    },
  });
}
