import { HarwestError } from "@harwest/core";
import { parseArgs } from "node:util";
import { listWorkspaceAgents } from "./commands/list";
import { runWorkspaceAgent } from "./commands/run";
import { version } from "../package.json";
import { agentUsage, createAgent } from "./commands/create/agent";
import { init } from "./commands/init";
import { preview } from "./commands/preview";
import { dim, gold, invocation } from "./ui/logger";
import { supportsColor } from "./ui/mascot";
import { harwestSprite } from "./ui/sprite";

const commandUsage: Record<string, string> = {
  init: "Usage: harwest init [name] [--provider name] [--model id]",
  create: agentUsage,
  list: "Usage: harwest list agents [--project name]",
  run: 'Usage: harwest run <name> "message" [--provider name] [--model id] [--project name]',
};

export async function runCli(argv: string[]) {
  const [command, ...args] = argv;
  if (!command || command === "--help" || command === "-h") {
    return printHelp();
  }
  if (command === "--version" || command === "-v") {
    return console.log(version);
  }

  // Preview handles its own arguments.
  if (command === "preview") {
    return preview(args);
  }

  if (!Object.hasOwn(commandUsage, command)) {
    throw new HarwestError(
      `Unknown command: ${command}\nRun harwest --help for available commands.`,
    );
  }
  const usage = commandUsage[command]!;
  const [firstArg, secondArg] = args;
  const wantsAgentHelp =
    command === "create" && firstArg === "agent" && secondArg === "--help";

  // Handle help before parsing flags so it also works after `create agent`.
  if (firstArg === "--help" || firstArg === "-h" || wantsAgentHelp) {
    return console.log(usage);
  }

  const { values, positionals } = parseOptions(args, usage);
  const { project, instructions, provider, model, json } = values;

  // The parser accepts the shared flags. Each command supports a subset.
  const supportsModelSelection = ["init", "create", "run"].includes(command);
  const hasModelSelection = provider !== undefined || model !== undefined;
  if (hasModelSelection && !supportsModelSelection) {
    throw new HarwestError(usage);
  }
  if (instructions !== undefined && command !== "create") {
    throw new HarwestError(usage);
  }

  switch (command) {
    case "init":
      if (project !== undefined) {
        throw new HarwestError(usage);
      }
      return init(positionals, json, provider, model);

    case "create": {
      const [subcommand, agentName] = positionals;
      if (subcommand !== "agent" || positionals.length > 2) {
        throw new HarwestError(usage);
      }
      return createAgent(agentName, values);
    }

    case "list": {
      const [subcommand] = positionals;
      if (subcommand !== "agents" || positionals.length !== 1) {
        throw new HarwestError(usage);
      }
      return listWorkspaceAgents(project, json);
    }

    case "run": {
      const [agentName, message] = positionals;
      if (!agentName || !message || positionals.length !== 2) {
        throw new HarwestError(usage);
      }
      return runWorkspaceAgent(agentName, message, values);
    }

    default:
      throw new HarwestError(usage);
  }
}

function parseOptions(args: string[], usage: string) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: {
        json: { type: "boolean", default: false },
        project: { type: "string" },
        provider: { type: "string" },
        instructions: { type: "string" },
        model: { type: "string" },
      },
    });
  } catch {
    throw new HarwestError(usage);
  }
}

function printHelp() {
  const color = supportsColor();
  const heading = color
    ? gold("HARWEST") + "   " + dim("v" + version)
    : "Usage: harwest <command>  v" + version;
  const lines = [
    heading,
    "",
    gold("Workspace"),
    "  init [name]           Start a project",
    "  preview               Show the mascot",
    gold("Agents"),
    "  create agent [name]   Write an agent",
    "  list agents           Show names and models",
    "  run <name> <message>  Get a reply",
    "",
    gold("Options"),
    "  --project <folder>    Choose a workspace",
    "  --provider <name>     Select a provider",
    "  --model <id>          Override the model",
    "  --json                Output JSON",
    "",
    dim("Try  ") + gold(invocation + " init render"),
  ];
  const columns = process.stdout.columns;
  if (color && columns >= 90) {
    const mascotRows = harwestSprite().split("\n");
    const sideBySide = lines.map((line, index) => {
      const mascotRow = mascotRows[index]!;
      // Color codes take up bytes but occupy no columns on screen.
      const visibleWidth = Bun.stringWidth(Bun.stripANSI(mascotRow));
      const padding = " ".repeat(40 - visibleWidth);
      return `  ${mascotRow}${padding}${line}`;
    });
    console.log(sideBySide.join("\n"));
    return;
  }

  if (color && process.stdout.rows >= 38) {
    console.log(harwestSprite(columns));
  }
  // Reduce the space between help columns on narrow terminals.
  const displayLines =
    columns < 48
      ? lines.map((line) => line.replace(/ {2,}(?=\S)/g, "  "))
      : lines;
  console.log(displayLines.join("\n"));
}
