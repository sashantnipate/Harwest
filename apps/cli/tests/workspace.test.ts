import { test, expect, beforeEach, afterEach } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  initializeProject,
  workspaceDefaults,
} from "../src/project/initialize";
import { loadAgent } from "../src/project/scaffold";

let root: string;
const original = process.cwd();

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "harwest-workspace-"));
  process.chdir(root);
});

afterEach(async () => {
  process.chdir(original);
  await rm(root, { recursive: true, force: true });
});

for (const provider of ["true", "123", "null"]) {
  test("workspace preserves provider ID " + provider, async () => {
    await initializeProject(".", provider);
    expect((await workspaceDefaults(root)).provider).toBe(provider);
  });
}

for (const yaml of [
  "[",
  "[]",
  "defaultModel: 42",
  "version: 2",
  "version: null",
]) {
  test("rejects invalid workspace " + yaml, async () => {
    await writeFile("harwest.yaml", yaml);
    await expect(workspaceDefaults(root)).rejects.toThrow();
  });
}

test("legacy combined IDs load without rewriting the workspace", async () => {
  const yaml = "defaultModel: openai/example";
  await writeFile("harwest.yaml", yaml);
  expect(await workspaceDefaults(root)).toEqual({
    provider: "openai",
    model: "example",
  });
  expect(await Bun.file("harwest.yaml").text()).toBe(yaml);
});

test("agent names must match their filenames", async () => {
  await initializeProject(".");
  await writeFile("agents/writer.yaml", "name: helper\ninstructions: Write");
  await expect(loadAgent(root, "writer")).rejects.toThrow("match the filename");
});
