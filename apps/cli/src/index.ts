#!/usr/bin/env bun
import { welcome } from "./mascot";
import { createAgentFile, init } from "./project";

const help = `Usage: harwest <command>

  init                 Set up a project in ./harwest
  create agent <name>  Write an agent YAML file [--instructions "text"]
  dev                  Start the local Harwest server
  preview              Show the Harwest mascot`;

async function main([command, ...args]: string[]) {
  switch (command) {
    case undefined:
    case "--help":
    case "-h":
      welcome();
      console.log(help);
      return;
    case "preview":
      if (args.length) throw Error("Usage: harwest preview (no image path required)");
      welcome(true);
      return;
    case "init":
      if (args.length) throw Error("Usage: harwest init");
      welcome();
      return init();
    case "create": {
      const [kind, name, flag, instructions] = args;
      if (kind !== "agent" || !name || !(args.length === 2 || (args.length === 4 && flag === "--instructions"))) {
        throw Error('Usage: harwest create agent <name> [--instructions "text"]');
      }
      welcome();
      return createAgentFile(name, instructions ?? "You are a helpful assistant.");
    }
    case "dev": {
      const { startServer } = await import("@harwest/server");
      const server = startServer();
      welcome();
      console.log(`Harwest running at ${server.url}health`);
      return;
    }
    default:
      throw Error(`Unknown command: ${command}\n${help}`);
  }
}

try {
  await main(Bun.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
