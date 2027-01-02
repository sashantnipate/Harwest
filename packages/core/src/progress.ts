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
  async function deliver(progress: Progress) {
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

      const limit = Promise.withResolvers<DeliveryFailure>();
      const cancel = () => limit.resolve("cancelled");
      const timer = setTimeout(() => limit.resolve("timeout"), adapterTimeoutMs);
      if (!signal?.aborted) signal?.addEventListener("abort", cancel, { once: true });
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
  }

  return async (progress: Progress) => {
    // After cancellation, delivery keeps its own deadline while the caller returns.
    const pending = deliver(progress);
    if (!signal?.aborted) await pending;
  };
}
