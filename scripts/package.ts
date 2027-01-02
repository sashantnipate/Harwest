import { version } from "../apps/cli/package.json";

// Derive the list from current sources so stale declarations in dist stay out.
const declarations = Array.from(
  new Bun.Glob("**/*.ts").scanSync("packages/core/src"),
  file => "types/" + file.replaceAll("\\", "/").replace(/\.ts$/, ".d.ts"),
);
const manifest = {
  name: "harwest",
  type: "module",
  version,
  private: true,
  engines: { node: ">=22.4" },
  // Node needs a real file path to launch the CLI from Yarn's ZIP cache.
  preferUnplugged: true,
  bin: { harwest: "harwest.mjs" },
  exports: {
    ".": { types: "./types/sdk.d.ts", import: "./agents.mjs" },
  },
  files: ["harwest.mjs", "agents.mjs", ...declarations],
};

await Bun.write("dist/package.json", JSON.stringify(manifest, null, 2) + "\n");
