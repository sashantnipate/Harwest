import { runAgent } from "@harwest/core";
import { stripVTControlCharacters } from "node:util";
import type { Options } from "../options";
import { workspaceDefaults } from "../project/initialize";
import { loadAgent, workspace } from "../project/scaffold";
import { dim, gold } from "../ui/logger";

export async function runWorkspaceAgent(
  agentName: string,
  message: string,
  options: Options,
) {
  const { project, provider, model, json } = options;
  const root = workspace(project);
  const savedAgent = await loadAgent(root, agentName);
  const defaults = await workspaceDefaults(root);
  const result = await runAgent(savedAgent, message, {
    workspace: defaults,
    override: { provider, model },
  });

  if (json) {
    console.log(JSON.stringify(result));
    return;
  }

  // Model and timing details are displayed only in an interactive terminal.
  if (process.stdout.isTTY) {
    const details = dim(`${result.model} · ${result.durationMs} ms`);
    console.log(`\n  ${gold(result.agent)}  ${details}\n`);
  }
  console.log(stripVTControlCharacters(result.text));
}
