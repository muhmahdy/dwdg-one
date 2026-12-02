// Bundles the server into the one file Vercel runs: api/[...path].js (every /api/... path). Vercel's own TypeScript step does not
// rewrite the ".ts" imports between our files, so the app is bundled here instead (esbuild comes with the repository's dev tools).
// Run: node server/scripts/build-vercel.mjs, then deploy the server folder: vercel deploy --prod (see docs/deployment/SERVER.md).
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
await build({
  entryPoints: [`${root}vercel/entry.ts`],
  outfile: `${root}api/[...path].js`,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  // Some dependencies are CommonJS and call require(): give the ES module a require.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  legalComments: "none",
  logLevel: "info",
});
