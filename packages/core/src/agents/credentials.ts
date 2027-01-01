import { HarwestError } from "../errors";
import { parseProvider } from "./models";

export function parseKeyVariable(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(value))
    throw new HarwestError("Use an environment variable name in apiKeyEnv.");
  return value;
}

export function parseApiKeyEnv(mapping: unknown): Record<string, string> {
  if (!mapping || typeof mapping !== "object" || Array.isArray(mapping))
    throw new HarwestError("Expected a provider mapping for apiKeyEnv.");
  const apiKeyEnv: Record<string, string> = Object.create(null);
  for (const [id, variable] of Object.entries(mapping)) {
    const provider = parseProvider(id)!;
    apiKeyEnv[provider] = parseKeyVariable(variable);
  }
  return apiKeyEnv;
}
