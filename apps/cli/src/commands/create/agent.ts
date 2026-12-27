import { HarwestError, agentSelection, resolveAgent } from "@harwest/core";
import { workspaceDefaults } from "../../project/initialize";
import { createAgentFile, workspace } from "../../project/scaffold";
import { dim, gold, logger, projectFlag } from "../../ui/logger";
import { showAgentHeader } from "../../ui/mascot";
import { interactive, prompts } from "../../ui/prompts";

export const agentUsage =
  'Usage: harwest create agent [name] [--provider name] [--model id] [--instructions "text"] [--project name]';
const defaultInstructions = "You are a helpful assistant.";

export async function createAgent(
  name: string | undefined,
  options: {
    project?: string;
    instructions?: string;
    provider?: string;
    model?: string;
    json: boolean;
  },
) {
  const prompt = !options.json && interactive();
  if (!name && !prompt) throw new HarwestError(agentUsage);

  const root = workspace(options.project);
  const fallback = await workspaceDefaults(root);
  let { instructions } = options;
  let { provider, model } = agentSelection(options, fallback.provider);

  if (prompt) {
    const title = name ? `Create agent · ${name}` : "Create agent";
    const workspaceLabel = root === "." ? "current directory" : root;
    const labels = [gold(title), `${dim("Workspace")}  ${workspaceLabel}`];
    await showAgentHeader(labels);
  }
  if (
    prompt &&
    (!name || (instructions === undefined && model === undefined))
  ) {
    const ui = prompts();
    try {
      name ??= (await ui.ask("Agent name", "[assistant]")) || "assistant";
      provider ??= await ui.provider("Provider", fallback.provider);
      const active = provider ?? fallback.provider;
      if (active && !model) {
        const inherited =
          active === fallback.provider ? fallback.model : undefined;
        model = await ui.model(active, inherited);
        ({ provider, model } = agentSelection({ provider, model }, active));
      }
      instructions ??=
        (await ui.ask(
          "Instructions",
          "[Enter to use the default assistant]",
        )) || defaultInstructions;
    } finally {
      ui.close();
    }
  }

  // Bind explicit models to their provider. Fully inherited agents should
  // still follow workspace changes.
  if (model !== undefined) provider ??= fallback.provider;

  const agent = {
    name: name ?? "",
    instructions: instructions ?? defaultInstructions,
    provider,
    model,
  };
  const path = await createAgentFile(agent, root);
  const effective = resolveAgent(agent, fallback);

  if (options.json)
    return console.log(
      JSON.stringify({
        name,
        path,
        provider: effective.provider ?? null,
        model: effective.model ?? null,
      }),
    );

  logger.success(`Created agent ${gold(agent.name)}`);
  console.log(`  ${dim("File")}      ${path}`);
  console.log(`  ${dim("Provider")}  ${effective.provider ?? "unset"}`);
  console.log(`  ${dim("Model")}     ${effective.model ?? "unset"}\n`);
  const providerFlag = effective.provider ? "" : " --provider <name>";
  const modelFlag = effective.model ? "" : " --model <id>";

  logger.next(
    `harwest run ${name} "Hello"${providerFlag}${modelFlag}${projectFlag(options.project)}`,
  );
}
