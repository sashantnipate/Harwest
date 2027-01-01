import { listAgents, workspace } from "../project/scaffold";
import { dim, gold, logger, projectFlag } from "../ui/logger";
import type { Options } from "../options";

export async function listWorkspaceAgents({ project, json }: Options) {
  const root = workspace(project);
  const agents = await listAgents(root);
  if (json) {
    console.log(JSON.stringify({ agents }));
    return;
  }

  console.log(`\n  ${gold("Agents")}  ${dim(String(agents.length))}\n`);
  if (agents.length === 0) {
    logger.next(`harwest create agent assistant${projectFlag(project)}`);
    return;
  }

  const nameWidth = Math.max(...agents.map((agent) => agent.name.length));
  for (const agent of agents) {
    const name = agent.name.padEnd(nameWidth);
    const provider = (agent.provider ?? "unset").padEnd(10);
    const model = dim(agent.model ?? "model unset");
    console.log(`  ${name}   ${provider}  ${model}`);
  }
}
