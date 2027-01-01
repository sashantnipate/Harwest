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
  "apiKeyEnv: []",
  "apiKeyEnv: {google: invalid-name}",
]) {
  test("rejects invalid workspace " + yaml, async () => {
    await writeFile("harwest.yaml", yaml);
    await expect(workspaceDefaults(root)).rejects.toThrow();
  });
}

test("workspace reads API key variable names by provider", async () => {
  await writeFile("harwest.yaml", "apiKeyEnv:\n  Google: MY_PERSONAL_KEY");
  expect(await workspaceDefaults(root)).toMatchObject({
    apiKeyEnv: { google: "MY_PERSONAL_KEY" },
  });
});

test("a model prefix cannot replace the default provider", async () => {
  await writeFile("harwest.yaml", "defaultModel: openai/example");
  await expect(workspaceDefaults(root)).rejects.toThrow("Set defaultProvider");
});

test("workspace model IDs stay literal", async () => {
  const yaml = "defaultProvider: openai\ndefaultModel: team/example";
  await writeFile("harwest.yaml", yaml);
  expect(await workspaceDefaults(root)).toEqual({
    provider: "openai",
    model: "team/example",
  });
  expect(await Bun.file("harwest.yaml").text()).toBe(yaml);
});

test("agent names must match their filenames", async () => {
  await initializeProject(".");
  await writeFile("agents/writer.yaml", "name: helper\ninstructions: Write");
  await expect(loadAgent(root, "writer")).rejects.toThrow("match the filename");
});

test("init preserves a broken config and refuses to report success", async () => {
  for (const yaml of ["", "version: 1\ndefaultProvider:", "[", "version: 2"]) {
    await writeFile("harwest.yaml", yaml);
    await expect(initializeProject(".")).rejects.toThrow();
    expect(await Bun.file("harwest.yaml").text()).toBe(yaml);
  }
});

test("concurrent init publishes one complete workspace without overwriting it", async () => {
  const providers = ["openai", "google"];
  const results = await Promise.all(
    providers.map((provider) => initializeProject(".", provider, "chat")),
  );
  expect(results.filter((result) => result.created)).toHaveLength(1);
  const winner = results.findIndex((result) => result.created);
  expect(await workspaceDefaults(root)).toEqual({
    provider: providers[winner],
    model: "chat",
  });
});
