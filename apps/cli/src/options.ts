import { parseArgs } from "node:util";
import { HarwestError } from "@harwest/core";

const options = {
  json: { type: "boolean", default: false },
  project: { type: "string" },
  provider: { type: "string" },
  instructions: { type: "string" },
  model: { type: "string" },
} as const;

export function parseOptions(args: string[], usage: string) {
  try {
    return parseArgs({ args, allowPositionals: true, options });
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
