import { logger } from "../ui/logger";
import { welcome } from "../ui/mascot";

export async function dev() {
  const { startServer } = await import("@harwest/server");
  const server = startServer();
  welcome();
  logger.info(`Harwest running at ${server.url}health`);
}
