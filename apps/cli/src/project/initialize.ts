import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { link, mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { projectName } from "./paths";
import { validateDefaults, workspaceDefaults, workspaceVersion } from "@harwest/core";

export async function initializeProject(
  input?: string,
  provider?: string,
  model?: string,
) {
  const defaults = validateDefaults(provider, model);
  const name = projectName(input);
  await mkdir(join(name, "agents"), { recursive: true });
  const config = join(name, "harwest.yaml");

  if (existsSync(config)) {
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
