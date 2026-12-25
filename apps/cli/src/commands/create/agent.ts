import { createAgentFile } from "../../project/scaffold";
import { logger } from "../../ui/logger";
import { welcome } from "../../ui/mascot";

export const agentUsage = 'Usage: harwest create agent <name> [--instructions "text"]';

export async function createAgent(args: string[]) {
  const [name, flag, instructions] = args;
  if (!name || !(args.length === 1 || (args.length === 3 && flag === "--instructions"))) {
    throw Error(agentUsage);
  }
  welcome();
  const path = await createAgentFile(name, instructions ?? "You are a helpful assistant.");
  logger.info(`Created ${path}`);
}
