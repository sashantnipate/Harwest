import { HarwestError } from "../errors";
import { generateText, type LanguageModel } from "ai";
import type { Agent } from "./agent.js";
import { parseApiKeyEnv } from "./credentials";
import type { Selection } from "./models.js";
import { resolveAgent } from "./resolve";
import { providerConfig } from "../providers/providers";

function requestFailure(
  error: unknown,
  provider: string,
  label: string,
  variable: string,
  model: string,
) {
  // SDK errors can include request data. Only show the status and a safe hint.
  const rawStatus = (error as { statusCode?: unknown } | null)?.statusCode;
  const status = typeof rawStatus === "number" ? rawStatus : undefined;
  const detail = status === undefined ? "" : ` (HTTP ${status})`;
  let hint = `Check ${variable}, access to ${model} and your connection.`;

  if (status === 401) hint = `Check ${variable}.`;
  if (status === 410)
    hint = "Check your provider's current models and update the agent or workspace model, " +
      "or the run override. For OpenAI-compatible providers, also check the API base URL.";
  if (status === 429) hint = "Check quota and rate limits.";
  if (error instanceof Error && error.name === "TimeoutError") {
    hint = "The request timed out.";
  }

  const failure = new HarwestError(`${label} request failed${detail}. ${hint}`, "REQUEST_FAILED");
  failure.provider = provider;
  failure.status = status;
  failure.retryable = status !== undefined && [408, 429, 500, 502, 503, 504].includes(status);
  return failure;
}

export type ExecutableAgent = Agent & { provider: string; model: string };

export interface AgentStep {
  id: "prepare" | "configure" | "generate";
  index: number;
  name: string;
  status: "running" | "completed" | "failed" | "cancelled";
  startedAt: number;
  finishedAt?: number;
  durationMs?: number;
}

export interface RunOptions {
  workspace?: Selection & { apiKeyEnv?: Record<string, string> };
  override?: Selection;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Direct callers must settle this hook promptly. The provider timeout only covers generation. */
  onStep?: (step: AgentStep) => void | Promise<void>;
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

  if (typeof prompt !== "string" || !prompt.trim()) throw new HarwestError("Enter a message.");
  if (!provider)
    throw new HarwestError(
      "Set agent.provider, options.override.provider or defaultProvider in harwest.yaml.", "MISSING_PROVIDER",
    );
  if (!model)
    throw new HarwestError(
      `Set a model for ${provider} using agent.model or options.override.model.`, "MISSING_MODEL",
    );

  return { name, provider, model, instructions, apiKeyEnv };
}

export function checkTimeout(value: unknown, name = "timeoutMs"): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 2_147_483_647)
    throw new HarwestError(`${name} must be an integer between 1 and 2147483647.`);
  return value;
}

export async function runAgent(
  input: Agent,
  prompt: string,
  options: RunOptions = {},
) {
  let index = 0;
  const timeout = options.timeoutMs ?? 120_000;

  async function notify(event: AgentStep) {
    // An observer must never turn a paid, successful request into a retry.
    try {
      await options.onStep?.(event);
    } catch {
      // Progress failures cannot change the model outcome.
    }
  }

  async function step<T>(id: AgentStep["id"], name: string, work: () => T | Promise<T>) {
    const info = { id, index: index++, name, startedAt: Date.now() };
    await notify({ ...info, status: "running" });
    const start = performance.now();
    let status: AgentStep["status"] = "failed";
    try {
      if (options.signal?.aborted) throw new HarwestError("Run cancelled.", "CANCELLED");
      const result = await work();
      status = "completed";
      return result;
    } catch (error) {
      if (error instanceof HarwestError) {
        error.step = id;
        if (error.code === "CANCELLED") status = "cancelled";
      }
      throw error;
    } finally {
      await notify({
        ...info, status, finishedAt: Date.now(),
        durationMs: Math.round(performance.now() - start),
      });
    }
  }

  const agent = await step("prepare", "Prepare agent", () => {
    checkTimeout(timeout);
    return prepareAgent(input, prompt, options);
  });
  const provider = await step("configure", "Configure provider", () => configureProvider(agent, options));
  return step("generate", "Generate reply", () => {
    const deadline = AbortSignal.timeout(timeout);
    const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
    return generateReply(agent, prompt, provider, signal, deadline);
  });
}

function configureProvider({ provider, apiKeyEnv }: ExecutableAgent, options: RunOptions) {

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
      `Set ${variable} in the environment to use ${label}.`, "MISSING_KEY",
    );

  // Pass a configured model object so the SDK calls the selected provider directly.
  const client: { languageModel(id: string): LanguageModel } = create({ apiKey, baseURL });
  return { client, label, variable };
}

async function generateReply(
  { name, provider, model, instructions }: ExecutableAgent,
  prompt: string,
  { client, label, variable }: ReturnType<typeof configureProvider>,
  signal: AbortSignal,
  deadline: AbortSignal,
) {
  const start = performance.now();
  const { text, totalUsage, finishReason } = await generateText({
    model: client.languageModel(model),
    instructions,
    prompt,
    providerOptions:
      provider === "openai" ? { openai: { store: false } } : undefined,
    maxRetries: 0,
    abortSignal: signal,
  }).catch((error) => {
    if (deadline.aborted && signal.reason === deadline.reason)
      throw new HarwestError("The request timed out.", "TIMEOUT");
    if (signal.aborted) throw new HarwestError("Run cancelled.", "CANCELLED");
    throw requestFailure(error, provider, label, variable, model);
  });

  if (!text.trim()) throw new HarwestError(`No text returned by ${model}.`, "EMPTY_REPLY");

  return {
    agent: name,
    provider,
    model,
    text,
    // Keep the public declaration independent of the bundled AI SDK.
    finishReason: String(finishReason),
    durationMs: Math.round(performance.now() - start),
    usage: {
      inputTokens: totalUsage.inputTokens,
      outputTokens: totalUsage.outputTokens,
    },
  };
}
