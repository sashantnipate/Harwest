import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { loadAgent, workspaceDefaults } from "./workspace/load.js";
import { HarwestError, type ErrorCode } from "./errors.js";
import { checkTimeout, runAgent, type AgentStep, type RunOptions as ExecutionOptions } from "./agents/run.js";
import { isAgentName, parseAgent, type Agent } from "./agents/agent.js";
import { selection } from "./agents/models.js";
import { reporter, type ProgressOptions } from "./progress.js";

export { HarwestError, type ErrorCode, type Agent, type AgentStep };
export type { RunEvent, RunAdapter, ProgressOptions } from "./progress.js";

export type AgentResult = Awaited<ReturnType<typeof runAgent>> & {
  runId: string;
  startedAt: number;
  finishedAt: number;
  totalDurationMs: number;
};

export type RunOptions = Omit<ExecutionOptions, "workspace" | "onStep"> & ProgressOptions;

function checkObject(value: unknown, name: string) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HarwestError(`Expected an object for ${name}.`);
}

function checkProgress({ adapter, adapterTimeoutMs, onAdapterError }: ProgressOptions) {
  if (adapter !== undefined && typeof adapter !== "function")
    throw new HarwestError("Expected an adapter function.");
  if (onAdapterError !== undefined && typeof onAdapterError !== "function")
    throw new HarwestError("Expected an onAdapterError function.");
  if (adapterTimeoutMs !== undefined) checkTimeout(adapterTimeoutMs, "adapterTimeoutMs");
}

/** The host owns scheduling, retries, and persistence. */
export function createHarwest(config: ProgressOptions & { workspace?: string } = {}) {
  checkObject(config, "Harwest configuration");
  checkProgress(config);
  const defaults = { ...config };
  if (defaults.workspace !== undefined && typeof defaults.workspace !== "string")
    throw new HarwestError("Expected a workspace path.");
  const root = resolve(defaults.workspace ?? ".");

  return {
    async run(input: string | Agent, prompt: string, options: RunOptions = {}): Promise<AgentResult> {
      const startedAt = Date.now();
      const start = performance.now();
      checkObject(options, "run options");
      checkProgress(options);
      const { signal, timeoutMs, override } = options;
      if (signal !== undefined && !(signal instanceof AbortSignal))
        throw new HarwestError("Expected an AbortSignal.");

      const runId = randomUUID();
      const name = typeof input === "string" ? input : input?.name;
      const emit = reporter(runId, isAgentName(name) ? name : "unknown", {
        adapter: options.adapter ?? defaults.adapter,
        adapterTimeoutMs: options.adapterTimeoutMs ?? defaults.adapterTimeoutMs,
        onAdapterError: options.onAdapterError ?? defaults.onAdapterError,
      }, signal);

      try {
        // Capture mutable inputs before an adapter or caller can change them.
        const saved = typeof input === "string" ? input : parseAgent(input);
        if (override !== undefined) checkObject(override, "override");
        const settings = selection(override?.provider, override?.model);
        if (timeoutMs !== undefined) checkTimeout(timeoutMs, "timeoutMs");
        await emit({ type: "started" });
        if (signal?.aborted) throw new HarwestError("Run cancelled.", "CANCELLED");

        const [agent, workspace] = await Promise.all([
          typeof saved === "string" ? loadAgent(root, saved) : saved,
          typeof saved === "string" || defaults.workspace !== undefined
            ? workspaceDefaults(root) : undefined,
        ]);
        const result = await runAgent(agent, prompt, {
          workspace, override: settings, signal, timeoutMs,
          onStep: step => emit({ type: "step", step }),
        });
        await emit({ type: "completed" });
        return {
          ...result, runId, startedAt, finishedAt: Date.now(),
          totalDurationMs: Math.round(performance.now() - start),
        };
      } catch (error) {
        const failure = error instanceof HarwestError
          ? error : new HarwestError("Agent execution failed.", "INTERNAL");
        failure.runId = runId;
        const { code } = failure;
        await emit({ type: code === "CANCELLED" ? "cancelled" : "failed", code });
        throw failure;
      }
    },
  };
}
