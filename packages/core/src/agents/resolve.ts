import { parseAgent, type Agent } from "./agent";
import { selection, type Provider, type Selection } from "./models";

export function resolveAgent(
  input: Agent,
  workspace: Provider | Selection = {},
  override: Selection = {},
) {
  const defaults =
    typeof workspace === "string"
      ? selection(workspace)
      : selection(workspace.provider, workspace.model);
  const agent = parseAgent(input);
  const originalProvider = agent.provider ?? defaults.provider;

  const flags = selection(override.provider, override.model);
  const provider = flags.provider ?? originalProvider;

  // Switching providers must not send a saved model ID to a different provider.
  const savedModel = provider === originalProvider ? agent.model : undefined;
  const inherited = provider === defaults.provider ? defaults.model : undefined;
  const model = flags.model ?? savedModel ?? inherited;

  const resolved = { ...agent, provider, model };
  // A single key belongs to the saved or inherited provider before overrides.
  if (typeof agent.apiKeyEnv === "string" && provider !== originalProvider)
    delete resolved.apiKeyEnv;
  return resolved;
}
