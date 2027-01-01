import { HarwestError } from "../errors";
import { parseApiKeyEnv, parseKeyVariable } from "./credentials";
import { selection } from "./models";

export interface Agent {
  name: string;
  instructions: string;
  provider?: string;
  model?: string;
  apiKeyEnv?: string | Record<string, string>;
}

export function validateName(name: string) {
  // Agent names become filenames, including on Windows.
  const validName = /^[a-z][a-z0-9_-]{0,63}$/;
  const reservedName = /^(con|prn|aux|nul|com\d|lpt\d)$/;

  if (!validName.test(name) || reservedName.test(name)) {
    throw new HarwestError(
      "Use a valid agent name starting with a lowercase letter (a-z, 0-9, _ or -, max 64).",
    );
  }
}

export function parseAgent(value: unknown): Readonly<Agent> {
  const agent = value as Partial<Agent> | null;

  if (typeof agent?.name !== "string") {
    throw new HarwestError("Missing agent name.");
  }

  validateName(agent.name);

  if (typeof agent.instructions !== "string" || !agent.instructions.trim()) {
    throw new HarwestError("Instructions cannot be empty.");
  }

  const { provider, model } = selection(agent.provider, agent.model);
  let keys = agent.apiKeyEnv;
  if (keys !== undefined) {
    keys = typeof keys === "string"
      ? parseKeyVariable(keys)
      : Object.freeze(parseApiKeyEnv(keys));
  }

  return Object.freeze({
    name: agent.name,
    instructions: agent.instructions,
    provider,
    model,
    apiKeyEnv: keys,
  });
}
