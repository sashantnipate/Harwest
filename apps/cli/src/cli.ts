import { agentUsage, createAgent } from "./commands/create/agent";
import { dev } from "./commands/dev";
import { init } from "./commands/init";
import { preview } from "./commands/preview";
import { logger } from "./ui/logger";
import { welcome } from "./ui/mascot";

const help = `Usage: harwest <command>

  init                 Set up a project in ./harwest
  create agent <name>  Write an agent YAML file [--instructions "text"]
  dev                  Start the local Harwest server
  preview              Show the Harwest mascot`;

export async function runCli([command, ...args]: string[]) {
  switch (command) {
    case undefined:
    case "--help":
    case "-h":
      welcome();
      logger.info(help);
      return;
    case "preview":
      return preview(args);
    case "init":
      return init(args);
    case "create":
      if (args[0] !== "agent") throw Error(agentUsage);
      return createAgent(args.slice(1));
    case "dev":
      return dev();
    default:
      throw Error(`Unknown command: ${command}\n${help}`);
  }
}
