import { HarwestError } from "../errors";
import type { Agent } from "./agent";
import { providerNames } from "../providers/providers";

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

export function selection(provider?: string, model?: string): Selection {
  let key = parseProvider(provider);

  if (model === undefined) return { provider: key };
  if (typeof model !== "string")
    throw new HarwestError("Expected a model name.");

  // Accept the combined IDs used by older agent files.
  const slash = model.indexOf("/");
  // Compatible providers can use a namespace as part of the actual model ID.
  const namespaced = key && !providerNames.has(key);
  if (slash >= 0 && !namespaced) {
    const prefix = parseProvider(model.slice(0, slash));

    if (key && key !== prefix) {
      throw new HarwestError("Provider and model disagree.");
    }

    key = prefix;
    model = model.slice(slash + 1);
  }

  if (!validModelId(model)) {
    throw new HarwestError("Enter a valid model ID.");
  }

  return { provider: key, model };
}

// A slash can belong to a compatible model ID. Keep its endpoint attached
// when persisting the choice so later workspace changes cannot reroute it.
export function agentSelection(input: Selection, fallback?: Provider) {
  const pinEndpoint =
    fallback &&
    !providerNames.has(fallback) &&
    typeof input.model === "string" &&
    input.model.includes("/");
  return selection(
    input.provider ?? (pinEndpoint ? fallback : undefined),
    input.model,
  );
}

export function resolveAgent(
  agent: Agent,
  workspace: Provider | Selection = {},
  override: Selection = {},
) {
  const defaults =
    typeof workspace === "string"
      ? selection(workspace)
      : selection(workspace.provider, workspace.model);
  // Legacy files can specify a provider in the model ID even when the workspace uses a custom endpoint.
  const saved = selection(agent.provider, agent.model);
  const originalProvider = saved.provider ?? defaults.provider;

  const flags = agentSelection(override, originalProvider);
  const provider = flags.provider ?? originalProvider;

  // Switching providers must not send a saved model ID to a different provider.
  const savedModel = provider === originalProvider ? saved.model : undefined;
  const inherited = provider === defaults.provider ? defaults.model : undefined;
  const selected = flags.model ?? savedModel ?? inherited;

  // Older workspaces can contain dotted Claude aliases.
  const model =
    provider === "anthropic"
      ? selected?.replace(/^(claude-\w+)-(\d+)\.(\d+)$/, "$1-$2-$3")
      : selected;

  const resolved = { ...agent, provider, model };
  // A single key belongs to the saved or inherited provider before overrides.
  if (typeof agent.apiKeyEnv === "string" && provider !== originalProvider)
    delete resolved.apiKeyEnv;
  return resolved;
}
