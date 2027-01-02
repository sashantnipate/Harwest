import { parseArgs } from "node:util";
import { HarwestError } from "@harwest/core";

const workspaceCommands = ["create", "list", "run"];
const modelCommands = ["init", "create", "run"];

function textOption(commands: string[], hint: string, description: string) {
  return { type: "string", commands, hint, description } as const;
}

const options = {
  project: textOption(workspaceCommands, "folder", "Choose a workspace"),
  provider: textOption(modelCommands, "name", "Select a provider"),
  model: textOption(modelCommands, "id", "Override the model"),
  instructions: textOption(["create"], "text", "Set agent instructions"),
  verbose: { type: "boolean", commands: ["run"], description: "Show agent steps and timings" },
  json: { type: "boolean", commands: ["init", ...workspaceCommands], description: "Output JSON" },
  help: { type: "boolean", short: "h", commands: null, description: "Show help" },
} as const;

function supported(command?: string) {
  return Object.entries(options).filter(
    ([, option]) => !command || !option.commands || option.commands.some(name => name === command),
  );
}

export function optionLabels(command?: string) {
  return supported(command).map(([name, option]) => ({
    label: option.type === "string" ? `--${name} <${option.hint}>` : `--${name}`,
    description: option.description,
  }));
}

export type Options = ReturnType<typeof parseOptions>["values"];

export function parseOptions(args: string[], command: string, usage: string) {
  try {
    const allowed = Object.fromEntries(supported(command));
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: allowed as typeof options,
    });
    return { positionals, values: { ...values, json: values.json ?? false } };
  } catch {
    throw new HarwestError(usage);
  }
}

// Error reporting must also work for malformed commands.
export function wantsJson(args: string[]) {
  // In lenient mode a missing string value can consume the terminator.
  const end = args.indexOf("--");
  const flags = end < 0 ? args : args.slice(0, end);
  return (
    parseArgs({ args: flags, options, strict: false, allowPositionals: true })
      .values.json === true
  );
}
