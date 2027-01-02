import type { AgentStep } from "./agents/run.js";
import type { ErrorCode } from "./errors.js";

type Progress =
  | { type: "started" }
  | { type: "step"; step: AgentStep }
  | { type: "completed" }
  | { type: "failed" | "cancelled"; code: ErrorCode };

export type RunEvent = Progress & {
  runId: string;
  agent: string;
  sequence: number;
  timestamp: number;
};

export type RunAdapter = (event: RunEvent, signal: AbortSignal) => void | Promise<void>;
type DeliveryFailure = "timeout" | "cancelled" | "rejected";

export interface ProgressOptions {
  adapter?: RunAdapter;
  adapterTimeoutMs?: number;
  onAdapterError?: (reason: DeliveryFailure, event: RunEvent) => void | Promise<void>;
}

export function reporter(
  runId: string,
  agent: string,
  { adapter, adapterTimeoutMs = 1000, onAdapterError }: ProgressOptions,
  signal?: AbortSignal,
) {
  let sequence = 0;
  return async (progress: Progress) => {
    if (!adapter) return;
    const event = { ...progress, runId, agent, sequence: ++sequence, timestamp: Date.now() };

    // A diagnostic callback must never change the provider outcome.
    function report(reason: DeliveryFailure) {
      if (onAdapterError) {
        void Promise.resolve().then(() => onAdapterError(reason, event)).catch(() => {});
      }
    }

    try {
      const delivery = new AbortController();
      const write = adapter(event, delivery.signal);
      if (!write) return;
      if (signal?.aborted) {
        // Attempt terminal notifications even when the caller stopped waiting.
        void Promise.resolve(write).catch(() => report("rejected"));
        return;
      }

      const limit = Promise.withResolvers<DeliveryFailure>();
      const cancel = () => limit.resolve("cancelled");
      const timer = setTimeout(() => limit.resolve("timeout"), adapterTimeoutMs);
      signal?.addEventListener("abort", cancel, { once: true });
      try {
        const reason = await Promise.race([Promise.resolve(write).then(() => undefined), limit.promise]);
        if (reason) {
          delivery.abort();
          report(reason);
        }
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
      }
    } catch {
      report("rejected");
    }
  };
}
