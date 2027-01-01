import { HarwestError } from "../errors";
import { generateText, type LanguageModel } from "ai";
import type { Agent } from "./agent";
import { parseApiKeyEnv } from "./credentials";
import type { Selection } from "./models";
import { resolveAgent } from "./resolve";
import { providerConfig } from "../providers/providers";

function requestFailure(
  error: unknown,
  label: string,
  variable: string,
  model: string,
) {
  // SDK errors can include request data. Only show the status and a safe hint.
  const status = (error as { statusCode?: number } | null)?.statusCode;
  const detail = typeof status === "number" ? ` (HTTP ${status})` : "";
  let hint = `Check ${variable}, access to ${model} and your connection.`;

  if (status === 401) hint = `Check ${variable}.`;
  if (status === 429) hint = "Check quota and rate limits.";
  if (error instanceof Error && error.name === "TimeoutError") {
    hint = "The request timed out.";
  }

  return new HarwestError(`${label} request failed${detail}. ${hint}`);
}

export type ExecutableAgent = Agent & { provider: string; model: string };

interface RunOptions {
  workspace?: Selection & { apiKeyEnv?: Record<string, string> };
  override?: Selection;
}

function prepareAgent(
  input: Agent,
  prompt: string,
  options: RunOptions,
): ExecutableAgent {
  const { name, provider, model, instructions, apiKeyEnv } = resolveAgent(
    input,
    options.workspace,
    options.override,
  );

  if (!prompt.trim()) throw new HarwestError("Enter a message.");
  if (!provider)
    throw new HarwestError(
      "Set defaultProvider in harwest.yaml or use --provider <name>.",
    );
  if (!model)
    throw new HarwestError(
      `Set a model for ${provider} in the agent YAML or use --model <id>.`,
    );

  return { name, provider, model, instructions, apiKeyEnv };
}

/** Resolve settings before reading credentials or sending a prompt. */
export async function runAgent(
  input: Agent,
  prompt: string,
  options: RunOptions = {},
) {
  const { name, provider, model, instructions, apiKeyEnv } = prepareAgent(
    input,
    prompt,
    options,
  );

  const workspaceKeys = options.workspace?.apiKeyEnv;
  const keys = workspaceKeys === undefined ? {} : parseApiKeyEnv(workspaceKeys);
  const agentKeys = typeof apiKeyEnv === "string" ? { [provider]: apiKeyEnv } : apiKeyEnv;
  const {
    create,
    apiKey,
    baseURL,
    variable,
    name: label,
  } = providerConfig(provider, { ...keys, ...agentKeys });
  if (!apiKey)
    throw new HarwestError(
      `Set ${variable} in your shell or .env to use ${label}.`,
    );

  // Pass a configured model object so the SDK calls the selected provider directly.
  const client: { languageModel(id: string): LanguageModel } = create({
    apiKey,
    baseURL,
  });
  const start = performance.now();
  const { text, totalUsage } = await generateText({
    model: client.languageModel(model),
    instructions,
    prompt,
    providerOptions:
      provider === "openai" ? { openai: { store: false } } : undefined,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(120_000),
  }).catch((error) => {
    throw requestFailure(error, label, variable, model);
  });

  if (!text.trim()) throw new HarwestError(`No text returned by ${model}.`);

  return {
    agent: name,
    provider,
    model,
    text,
    durationMs: Math.round(performance.now() - start),
    usage: {
      inputTokens: totalUsage.inputTokens,
      outputTokens: totalUsage.outputTokens,
    },
  };
}
