import { workspaceDefaults } from "./initialize";
import {
  HarwestError,
  resolveAgent,
  parseAgent,
  validateName,
  type Agent,
} from "@harwest/core";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { defaultProject, projectName } from "./paths";

export function workspace(project?: string) {
  const options =
    project === undefined
      ? [".", defaultProject, "harwest"]
      : [projectName(project)];
  const root = options.find((dir) => existsSync(join(dir, "harwest.yaml")));
  if (!root)
    throw new HarwestError(
      "Run harwest init first, or select a workspace with --project <name>.",
    );
  return root;
}

export async function createAgentFile(agent: Agent, root: string) {
  validateName(agent.name);
  const path = join(root, "agents", agent.name + ".yaml");
  const yaml = Object.entries(agent)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}\n`)
    .join("");
  try {
    await writeFile(path, yaml, { flag: "wx" });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EEXIST")
      throw new HarwestError(`Agent already exists at ${path}`);
    if (code === "ENOENT") throw new HarwestError("Run harwest init first.");
    throw error;
  }
  return path;
}

export async function loadAgent(root: string, name: string) {
  validateName(name);
  const path = join(root, "agents", name + ".yaml");
  const text = await readFile(path, "utf8").catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    throw new HarwestError(`No agent at ${path}. Run harwest list agents.`);
  });

  let value: unknown;
  try {
    value = parse(text);
  } catch {
    throw new HarwestError(`Invalid YAML in ${path}.`);
  }

  try {
    const agent = parseAgent(value);
    if (agent.name !== name)
      throw new HarwestError("Agent name must match the filename.");
    return agent;
  } catch (error) {
    if (!(error instanceof HarwestError)) throw error;
    throw new HarwestError(`${path}: ${error.message}`);
  }
}

export async function listAgents(root: string) {
  const fallback = await workspaceDefaults(root);
  const files = await readdir(join(root, "agents"));
  return Promise.all(
    files
      .filter((f) => f.endsWith(".yaml"))
      .sort()
      .map(async (file) => {
        const { name, provider, model } = resolveAgent(
          await loadAgent(root, file.slice(0, -5)),
          fallback,
        );
        return { name, provider: provider ?? null, model: model ?? null };
      }),
  );
}
