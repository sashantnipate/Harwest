import { HarwestError } from "@harwest/core";
import { wantsJson } from "../options";
import { logger } from "../ui/logger";

export function handleError(error: unknown) {
  let message = error instanceof Error ? error.message : String(error);
  if (error instanceof HarwestError) {
    if (error.code === "MISSING_PROVIDER")
      message = "Set defaultProvider in harwest.yaml or use --provider <name>.";
    if (error.code === "MISSING_MODEL")
      message = "Set a model in the agent YAML or use --model <id>.";
  }
  if (wantsJson(process.argv.slice(2)))
    console.error(JSON.stringify({ error: message }));
  else logger.error(message);
  process.exitCode = 1;
}
