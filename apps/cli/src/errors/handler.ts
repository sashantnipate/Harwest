import { wantsJson } from "../options";
import { logger } from "../ui/logger";

export function handleError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (wantsJson(process.argv.slice(2)))
    console.error(JSON.stringify({ error: message }));
  else logger.error(message);
  process.exitCode = 1;
}
