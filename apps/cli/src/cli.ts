import { HarwestError } from "@harwest/core";
import { version } from "../package.json";
import { createAgent } from "./commands/create/agent";
import { init } from "./commands/init";
import { listWorkspaceAgents } from "./commands/list";
import { preview } from "./commands/preview";
import { runWorkspaceAgent } from "./commands/run";
import { optionLabels, parseOptions, type Options } from "./options";
import { printHelp } from "./ui/help";

interface Command {
  name: string;
  subcommand?: string;
  args?: string;
  description: string;
  execute(args: string[], options: Options, usage: string): void | Promise<void>;
}

const commands: Command[] = [
  {
    name: "init",
    args: "[name]",
    description: "Start a project",
    execute(args, options, usage) {
      if (args.length > 1) throw new HarwestError(usage);
      return init(args[0], options);
    },
  },
  {
    name: "preview",
    description: "Show the mascot",
    execute: preview,
  },
  {
    name: "create",
    subcommand: "agent",
    args: "[name]",
    description: "Write an agent",
    execute(args, options, usage) {
      if (args.length > 1) throw new HarwestError(usage);
      return createAgent(args[0], options, usage);
    },
  },
  {
    name: "list",
    subcommand: "agents",
    description: "Show names and models",
    execute(args, options, usage) {
      if (args.length) throw new HarwestError(usage);
      return listWorkspaceAgents(options);
    },
  },
  {
    name: "run",
    args: "<name> <message>",
    description: "Get a reply",
    execute(args, options, usage) {
      const [name, message] = args;
      if (!name || !message || args.length !== 2) throw new HarwestError(usage);
      return runWorkspaceAgent(name, message, options);
    },
  },
];

function title({ name, subcommand, args }: Command) {
  return [name, subcommand, args].filter(Boolean).join(" ");
}

export async function runCli([name, ...args]: string[]) {
  if (!name || name === "--help" || name === "-h") {
    const rows = commands.map(command => ({
      title: title(command),
      description: command.description,
    }));
    return printHelp(rows);
  }
  if (name === "--version" || name === "-v") return console.log(version);

  const command = commands.find(command => command.name === name);
  if (!command) {
    throw new HarwestError(
      `Unknown command: ${name}\nRun harwest --help for available commands.`,
    );
  }

  const flags = optionLabels(name).map(({ label }) => `[${label}]`);
  const usage = ["Usage: harwest", title(command), ...flags].join(" ");
  const { values, positionals } = parseOptions(args, name, usage);
  if (command.subcommand && (!values.help || positionals.length)) {
    if (positionals.shift() !== command.subcommand) throw new HarwestError(usage);
  }
  if (values.help) return console.log(usage);
  return command.execute(positionals, values, usage);
}
