import { initializeProject } from "../project/initialize";
import { welcome } from "../ui/mascot";
import { logger } from "../ui/logger";

export async function init(args: string[]) {
  if (args.length) throw Error("Usage: harwest init");
  welcome();
  const { config, created } = await initializeProject();
  if (!created) logger.info(`Keeping existing ${config}`);
  logger.info("Ready. Run harwest create agent assistant");
}
