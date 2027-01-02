import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { HarwestError } from "../errors";
import { parseAgent, validateName } from "../agents/agent";
import { selection } from "../agents/models";
import { parseApiKeyEnv } from "../agents/credentials";

export const workspaceVersion = 1;

export async function workspaceDefaults(root: string) {
  const path = join(root, "harwest.yaml");
  const text = await readFile(path, "utf8").catch((error) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw new HarwestError(`No workspace at ${path}.`);
    throw error;
  });
  if (!text.trim()) {
    throw new HarwestError("Empty harwest.yaml. Repair it before continuing.");
  }

  let config;
  try {
    config = parse(text);
  } catch {
    throw new HarwestError("Invalid YAML in harwest.yaml.");
  }
  if (config == null) return {};
  if (typeof config !== "object" || Array.isArray(config))
    throw new HarwestError("Expected a mapping in harwest.yaml.");

  const fields = config as {
    version?: unknown;
    defaultProvider?: string;
    defaultModel?: string;
    apiKeyEnv?: unknown;
  };
  if (fields.version !== undefined && fields.version !== workspaceVersion) {
    throw new HarwestError(
      "Unsupported harwest.yaml version. Expected version 1.",
    );
  }

  const defaults = validateDefaults(fields.defaultProvider, fields.defaultModel);
  const mapping = fields.apiKeyEnv;
  if (mapping === undefined) return defaults;
  return { ...defaults, apiKeyEnv: parseApiKeyEnv(mapping) };
}

export function validateDefaults(provider?: string, model?: string) {
  const defaults = selection(provider, model);
  if (defaults.model && !defaults.provider) {
    throw new HarwestError(
      "Set defaultProvider in harwest.yaml when setting defaultModel.",
    );
  }
  return defaults;
}

export async function loadAgent(root: string, name: string) {
  validateName(name);
  const path = join(root, "agents", name + ".yaml");
  const text = await readFile(path, "utf8").catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    throw new HarwestError(`No agent at ${path}.`);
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
