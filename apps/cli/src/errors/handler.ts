import { logger } from "../ui/logger";

export function handleError(error: unknown) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
