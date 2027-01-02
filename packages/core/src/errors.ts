export type ErrorCode =
  | "INVALID_INPUT" | "MISSING_PROVIDER" | "MISSING_MODEL" | "MISSING_KEY"
  | "REQUEST_FAILED" | "EMPTY_REPLY" | "TIMEOUT" | "CANCELLED" | "INTERNAL";

/** Messages are safe to show in both terminal and JSON output. */
export class HarwestError extends Error {
  override name = "HarwestError";
  runId?: string;
  status?: number;
  provider?: string;
  step?: string;
  retryable = false;

  constructor(message: string, readonly code: ErrorCode = "INVALID_INPUT") {
    super(message);
  }
}
