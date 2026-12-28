import { randomUUID } from "node:crypto";
import { link, mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { projectName } from "./paths";
import { HarwestError, parseApiKeyEnv, selection } from "@harwest/core";

const workspaceVersion = 1;

export async function workspaceDefaults(root: string) {
  const file = Bun.file(join(root, "harwest.yaml"));
  const text = await file.text();
  if (!text.trim()) {
    throw new HarwestError("Empty harwest.yaml. Repair it before continuing.");
  }

  let config;
  try {
    config = Bun.YAML.parse(text);
  } catch {
    throw new HarwestError("Invalid YAML in harwest.yaml.");
  }
  if (config == null) return {};
  if (typeof config !== "object" || Array.isArray(config))
    throw new HarwestError("Expected a mapping in harwest.yaml.");

  // Unversioned workspaces use the same fields. Normalize legacy combined
  // model IDs in memory so loading a workspace preserves comments and edits.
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

function validateDefaults(provider?: string, model?: string) {
  const defaults = selection(provider, model);
  if (defaults.model && !defaults.provider) {
    throw new HarwestError(
      "Set defaultProvider in harwest.yaml or use --provider with --model.",
    );
  }
  return defaults;
}

export async function initializeProject(
  input?: string,
  provider?: string,
  model?: string,
) {
  const defaults = validateDefaults(provider, model);
  const name = projectName(input);
  await mkdir(join(name, "agents"), { recursive: true });
  const config = join(name, "harwest.yaml");

  if (await Bun.file(config).exists()) {
    await workspaceDefaults(name);
    return { config, created: false };
  }

  const lines = [`version: ${workspaceVersion}`];

  // YAML treats bare IDs such as "true" and "123" as non-string scalars.
  if (defaults.provider)
    lines.push(`defaultProvider: ${JSON.stringify(defaults.provider)}`);
  if (defaults.model)
    lines.push(`defaultModel: ${JSON.stringify(defaults.model)}`);

  // Publish only complete YAML. A hard link, unlike rename, cannot replace
  // a workspace another init created while this one was writing.
  const temp = config + "." + randomUUID();
  await writeFile(temp, lines.join("\n") + "\n", { flag: "wx" });
  try {
    await link(temp, config);
    return { config, created: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    await workspaceDefaults(name);
    return { config, created: false };
  } finally {
    await unlink(temp);
  }
}
