import { HarwestError } from "../errors";
import type { Agent } from "./agent.js";

export type Provider = string;
export type Selection = Pick<Agent, "provider" | "model">;

export function validModelId(id: unknown): id is string {
  return typeof id === "string" && /^[\w.-][\w.:-]*(\/[\w.:-]+)*$/.test(id);
}

export function parseProvider(value: unknown): Provider | undefined {
  if (value === undefined) return undefined;

  const provider = typeof value === "string" ? value.trim().toLowerCase() : "";

  if (!/^[a-z0-9][a-z0-9._-]*$/.test(provider)) {
    throw new HarwestError("Enter a provider ID, for example mistral.");
  }

  return provider;
}

export function selection(provider?: string, model?: string): Selection {
  if (model !== undefined && !validModelId(model)) {
    throw new HarwestError("Enter a valid model ID.");
  }

  return { provider: parseProvider(provider), model };
}
