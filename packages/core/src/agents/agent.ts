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

export function isAgentName(name: unknown): name is string {
  // Agent names become filenames, including on Windows.
  const validName = /^[a-z][a-z0-9_-]{0,63}$/;
  const reservedName = /^(con|prn|aux|nul|com\d|lpt\d)$/;

  return typeof name === "string" && validName.test(name) && !reservedName.test(name);
}

export function validateName(name: string) {
  if (!isAgentName(name)) {
    throw new HarwestError(
      "Use a valid agent name starting with a lowercase letter (a-z, 0-9, _ or -, max 64).",
    );
  }
}

// Only reuse immutable objects validated here, never arbitrary frozen input.
const validated = new WeakSet<object>();

export function parseAgent(value: unknown): Readonly<Agent> {
  const agent = value as Partial<Agent> | null;

  if (typeof agent?.name !== "string") {
    throw new HarwestError("Missing agent name.");
  }
  if (validated.has(agent)) return agent as Readonly<Agent>;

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

  const parsed = Object.freeze({
    name: agent.name,
    instructions: agent.instructions,
    provider,
    model,
    apiKeyEnv: keys,
  });
  validated.add(parsed);
  return parsed;
}
