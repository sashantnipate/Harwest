import { $ } from "bun";
import assert from "node:assert/strict";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { version } from "../apps/cli/package.json";

const archive = resolve(`dist/harwest-${version}.tgz`);
const managers = ["npm", "bun"];
if (process.env.HARWEST_ALL_MANAGERS === "true") managers.push("pnpm", "yarn");

for (const manager of managers) {
  const project = await mkdtemp(join(tmpdir(), "harwest-compat-"));
  try {
    console.log(`Checking installation with ${manager}`);
    await copyFile(archive, join(project, "harwest.tgz"));
    await writeFile(join(project, "package.json"), JSON.stringify({
      private: true,
      dependencies: { harwest: "file:./harwest.tgz" },
      scripts: { verify: "harwest --version" },
    }));

    const flags = manager === "npm"
      ? ["--offline", "--ignore-scripts", "--no-audit", "--no-fund"]
      : [];
    await $`${manager} install ${flags}`.cwd(project).env({
      ...process.env,
      YARN_ENABLE_IMMUTABLE_INSTALLS: "false",
      YARN_ENABLE_NETWORK: "false",
    });
    const output = await $`${manager} run verify`.cwd(project).text();
    assert.equal(output.trim().split("\n").at(-1), version, manager);

    // The same bundle only needs the full runtime suite once.
    if (manager === "npm") await checkRuntimes(project);
  } finally {
    await rm(project, { recursive: true, force: true });
  }
}

async function checkRuntimes(project: string) {
  const installed = join(project, "node_modules", "harwest");
  const manifest = await Bun.file(join(installed, "package.json")).json();
  const entry = join(installed, manifest.bin.harwest);
  const probe = join(project, "agent-check.mjs");
  await copyFile("scripts/agent-check.mjs", probe);

  await writeFile(join(project, "consumer.mts"), `
    import { createHarwest, type RunOptions } from "harwest";
    const options: RunOptions = {
      adapter(event) {
        if (event.type === "step") console.log(event.step.id);
        const id: string = event.runId;
        // @ts-expect-error Progress events never expose model output.
        if (event.type === "completed") console.log(event.result);
      },
    };
    const client = createHarwest({ workspace: "." });
    const text: string = (await client.run("writer", "hi", options)).text;
    // @ts-expect-error Agent instructions are required.
    client.run({ name: "writer" }, "hi");
  `);
  await $`tsc --ignoreConfig --strict --noEmit --module nodenext --target es2022 ${join(project, "consumer.mts")}`;

  for (const runtime of ["node", "bun"]) {
    console.log(`Testing installed Harwest ${version} with ${runtime}`);
    await $`${runtime} ${probe}`.cwd(project);
    await $`bun test apps/cli/tests/cli.test.ts apps/cli/tests/agents.test.ts`.env({
      ...process.env,
      HARWEST_TEST_CLI: entry,
      HARWEST_TEST_RUNTIME: runtime,
    });
  }
}
