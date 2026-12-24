// Bundles the plugin's server into one file, so installing the plugin needs no npm install.
import {build} from "esbuild";

await build({
  entryPoints: ["plugin/src/server.ts"],
  outfile: "plugin/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  legalComments: "eof",
  banner: {js: 'import {createRequire} from "node:module"; const require = createRequire(import.meta.url);'},
});
