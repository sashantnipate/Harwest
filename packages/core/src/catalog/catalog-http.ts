import { setTimeout as wait } from "node:timers/promises";

export type RequestModels = (
  url: string,
  options: RequestInit,
) => Promise<Response>;

interface CatalogRequest {
  url: string;
  headers?: Headers;
  credential?: string;
  signal?: AbortSignal;
  timeoutMs: number;
}

const retryable = new Set([408, 429, 500, 502, 503, 504]);
const maxAttempts = 3;

function retryDelay(response: Response, backoff: number) {
  const value = response.headers.get("retry-after");
  if (!value) return backoff;

  const delay = /^\d+$/.test(value)
    ? Number(value) * 1000
    : Date.parse(value) - Date.now();

  return Number.isFinite(delay) ? Math.max(delay, backoff) : backoff;
}

function httpReason(status: number, credential?: string) {
  if (status === 401 && credential) return `Invalid ${credential} (HTTP 401)`;
  if (status === 403) return "Model listing denied (HTTP 403)";
  if (status === 429) return "Rate limited (HTTP 429)";
  return `Model list unavailable (HTTP ${status})`;
}

function networkReason(error: unknown) {
  if (!(error instanceof Error)) return "Network request failed";
  if (error.name === "TimeoutError") return "Request timed out";

  const cause = error.cause as NodeJS.ErrnoException | undefined;
  const code = (error as NodeJS.ErrnoException).code ?? cause?.code;

  switch (code) {
    case "ETIMEDOUT":
      return "Request timed out";
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return "DNS lookup failed";
    case "ECONNREFUSED":
      return "Connection refused";
    case "ECONNRESET":
      return "Connection reset";
    default:
      return "Network request failed";
  }
}

type Result = { data: unknown } | { error: string };

// Only retry transport failures and temporary HTTP errors. Parsing a catalog
// happens separately so a malformed entry never triggers another download.
export async function fetchCatalog(
  request: RequestModels,
  options: CatalogRequest,
): Promise<Result> {
  const { url, headers, credential, signal, timeoutMs } = options;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(timeoutMs);
    const lastAttempt = attempt === maxAttempts - 1;
    let delay = 250 * 2 ** attempt;

    try {
      const response = await request(url, {
        headers,
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });

      if (response.ok) return { data: await response.json() };

      delay = retryDelay(response, delay);
      await response.body?.cancel().catch(() => {});

      // Let the user decide when to retry a long provider cooldown.
      if (lastAttempt || !retryable.has(response.status) || delay > 2000) {
        return { error: httpReason(response.status, credential) };
      }
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof SyntaxError)
        return { error: "Invalid model list response" };
      if (lastAttempt) {
        return {
          error: timeout.aborted ? "Request timed out" : networkReason(error),
        };
      }
    }

    await wait(delay, undefined, { signal });
  }

  return { error: "Network request failed" };
}
