import { fetchCatalog, type RequestModels } from "./catalog-http";
import { modelCache } from "./model-cache";
import { validModelId } from "../agents/models";
import { providerConfig } from "../providers/providers";

interface DiscoveryOptions {
  refresh?: boolean;
  cacheDir?: string | false;
  signal?: AbortSignal;
}

interface ModelList {
  ids: string[];
  source: string;
  issue?: string;
}

function unavailable(issue: string): ModelList {
  return { ids: [], source: issue, issue };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function includes(value: unknown, item: string) {
  return Array.isArray(value) && value.includes(item);
}

function accountId(provider: string, entry: Record<string, unknown>) {
  if (provider === "google") {
    if (!includes(entry.supportedGenerationMethods, "generateContent")) return;
    if (typeof entry.name === "string")
      return entry.name.replace(/^models\//, "");
    return;
  }

  if (
    record(entry.capabilities) &&
    entry.capabilities.completion_chat === false
  )
    return;
  return entry.id;
}

// Some providers only supply IDs. Avoid assuming that all chat models share
// a name prefix, especially for fine-tuned and newly released models.
const nonChatModel =
  /(^|-)(audio|image|tts|realtime|transcribe|embedding|live|batch|video|whisper|moderation|dall-e|sora)(-|$)/i;

function accountIds(provider: string, data: Record<string, unknown>) {
  const entries = data.data ?? data.models;
  if (!Array.isArray(entries)) return;

  const ids: string[] = [];
  for (const entry of entries) {
    if (!record(entry)) continue;
    const id = accountId(provider, entry);
    if (validModelId(id) && !nonChatModel.test(id)) ids.push(id);
  }
  return ids;
}

function headersFor(provider: string, apiKey: string) {
  if (provider === "anthropic") {
    return new Headers({
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    });
  }
  if (provider === "google") return new Headers({ "x-goog-api-key": apiKey });
  return new Headers({ Authorization: `Bearer ${apiKey}` });
}

export async function discoverModels(
  provider: string,
  request: RequestModels = fetch,
  options: DiscoveryOptions = {},
): Promise<ModelList> {
  options.signal?.throwIfAborted();

  let config;
  try {
    config = providerConfig(provider);
  } catch (error) {
    return unavailable(
      error instanceof Error ? error.message : "Invalid provider",
    );
  }

  const { baseURL, apiKey, variable, name } = config;
  if (!apiKey) return unavailable(`Missing ${variable}`);

  const cache = modelCache(provider, baseURL, apiKey, options.cacheDir);
  const cached = await cache?.read();
  if (cached?.fresh && !options.refresh) {
    return { ids: cached.ids, source: `Cached ${name} models` };
  }

  const url = new URL(`${baseURL}/models`);
  const headers = headersFor(provider, apiKey);
  const ids = new Set<string>();
  const seen = new Set<string>();

  for (;;) {
    const result = await fetchCatalog(request, {
      url: url.href,
      headers,
      credential: variable,
      signal: options.signal,
      timeoutMs: 10_000,
    });
    if ("error" in result) return fallback(result.error);

    options.signal?.throwIfAborted();
    const page = result.data;
    if (!record(page)) return fallback("Invalid model list response");
    const pageIds = accountIds(provider, page);
    if (!pageIds) return fallback("Invalid model list response");
    for (const id of pageIds) ids.add(id);

    // Even a page containing only filtered models can have a successor.
    // Keep credentials on the configured host by changing only the cursor.
    let cursor: unknown;
    if (provider === "google" && page.nextPageToken) {
      cursor = page.nextPageToken;
    } else if (provider === "anthropic" && page.has_more === true) {
      cursor = page.last_id;
    } else {
      break;
    }
    if (typeof cursor !== "string" || !cursor || seen.has(cursor)) {
      return fallback("Invalid model list cursor");
    }
    seen.add(cursor);
    url.searchParams.set(
      provider === "google" ? "pageToken" : "after_id",
      cursor,
    );
  }

  if (!ids.size) return fallback(`No text models listed by ${name}`);
  const complete = [...ids].sort();
  await cache?.save(complete);
  return { ids: complete, source: `Live ${name} models` };

  function fallback(reason: string): ModelList {
    if (!cached) return unavailable(reason);
    const label = cached.fresh ? "Cached models" : "Expired cache";
    const issue = `${label} · ${reason} · access unverified`;
    return { ids: cached.ids, source: issue, issue };
  }
}

const publicURL = "https://ai-gateway.vercel.sh/v1/models";
const publicCatalogName = "Vercel AI Gateway catalog";

// One credential-free download serves every provider. Keep the provider prefix
// in the shared cache and strip it only when building the picker.
function publicIds(data: unknown) {
  if (!record(data) || !Array.isArray(data.data)) return [];
  const ids = new Set<string>();
  for (const model of data.data) {
    if (!record(model) || model.type !== "language") continue;
    const { id, modalities } = model;
    if (!validModelId(id) || !id.includes("/") || id.endsWith("-batch"))
      continue;
    if (record(modalities)) {
      if (!includes(modalities.input, "text")) continue;
      if (!includes(modalities.output, "text")) continue;
    }
    // Claude's direct API hyphenates version numbers in its model IDs.
    ids.add(
      id.replace(/^(anthropic\/claude-[a-z]+-\d+)\.(\d+)(?=-|$)/, "$1-$2"),
    );
  }
  return [...ids];
}

async function publicModels(
  request: RequestModels,
  options: DiscoveryOptions,
): Promise<ModelList> {
  const cache = modelCache("public", publicURL, "", options.cacheDir);
  const cached = await cache?.read();
  if (cached?.fresh && !options.refresh) {
    return { ids: cached.ids, source: `${publicCatalogName} (cached)` };
  }

  const result = await fetchCatalog(request, {
    url: publicURL,
    signal: options.signal,
    timeoutMs: 20_000,
  });
  const ids = "data" in result ? publicIds(result.data) : [];

  if (ids.length) {
    await cache?.save(ids);
    return { ids, source: `${publicCatalogName} (live)` };
  }

  const reason = "error" in result ? result.error : "Empty catalog";
  const label = cached ? "using cached list" : "unavailable";
  const issue = `${publicCatalogName} ${label} · ${reason}`;
  return { ids: cached?.ids ?? [], source: issue, issue };
}

export async function pickerModels(
  provider: string,
  request: RequestModels = fetch,
  options: DiscoveryOptions = {},
): Promise<ModelList> {
  options.signal?.throwIfAborted();
  const catalog = await publicModels(request, options);
  const prefix = provider + "/";
  const ids = catalog.ids
    .filter((id) => id.startsWith(prefix))
    .map((id) => id.slice(prefix.length))
    .sort();
  return { ...catalog, ids };
}
