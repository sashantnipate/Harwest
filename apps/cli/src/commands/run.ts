import { createHarwest } from "@harwest/core";
import { stripVTControlCharacters } from "node:util";
import type { Options } from "../options";
import { workspace } from "../project/scaffold";
import { dim, gold } from "../ui/logger";
import { runProgress } from "../ui/run-progress";

export async function runWorkspaceAgent(
  agentName: string,
  message: string,
  options: Options,
) {
  const { project, provider, model, verbose, json } = options;
  const client = createHarwest({ workspace: workspace(project) });
  let progress: ReturnType<typeof runProgress> | undefined;
  const result = await client.run(agentName, message, {
    override: { provider, model },
    adapter(event) {
      if (!verbose || json || event.type !== "step") return;
      progress ??= runProgress(event.agent);
      progress.onStep(event.step);
    },
  });

  if (json) {
    console.log(JSON.stringify(result));
    return;
  }

  if (progress) {
    progress.finish(result.model);
  } else if (process.stdout.isTTY) {
    const details = dim(`${result.model} · ${result.durationMs} ms`);
    console.log(`\n  ${gold(result.agent)}  ${details}\n`);
  }
  console.log(stripVTControlCharacters(result.text));
  if (result.finishReason === "length")
    console.error("The answer was cut short by the model's token limit.");
}
