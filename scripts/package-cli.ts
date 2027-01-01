import { version } from "../apps/cli/package.json";

// The bundle already contains core and the CLI's runtime dependencies.
const manifest = {
  name: "harwest",
  version,
  private: true,
  bin: { harwest: "harwest.mjs" },
  files: ["harwest.mjs"],
};

await Bun.write("dist/package.json", JSON.stringify(manifest, null, 2) + "\n");
