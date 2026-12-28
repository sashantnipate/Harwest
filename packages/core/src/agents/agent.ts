import { HarwestError } from "../errors";
import { parseApiKeyEnv, parseKeyVariable, selection } from "./models";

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

export function validateAgent(value: unknown): Agent {
  const agent = value as Partial<Agent> | null;

  if (typeof agent?.name !== "string") {
    throw new HarwestError("Missing agent name.");
  }

  validateName(agent.name);

  if (typeof agent.instructions !== "string" || !agent.instructions.trim()) {
    throw new HarwestError("Instructions cannot be empty.");
  }

  return {
    name: agent.name,
    instructions: agent.instructions,
    provider: agent.provider,
    model: agent.model,
    ...(agent.apiKeyEnv === undefined
      ? {}
      : {
          apiKeyEnv: typeof agent.apiKeyEnv === "string"
            ? parseKeyVariable(agent.apiKeyEnv)
            : parseApiKeyEnv(agent.apiKeyEnv),
        }),
  };
}

export function parseAgent(value: unknown) {
  const agent = validateAgent(value);
  return { ...agent, ...selection(agent.provider, agent.model) };
}
