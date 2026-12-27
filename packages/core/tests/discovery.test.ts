import { fetchCatalog } from "../src/catalog/catalog-http";
import { setTestEnv, useTestProvider } from "./fixtures";
import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discoverModels } from "../src";

const models = (id: string) => Response.json({ data: [{ id }] });

test("cache hits, refresh, expiry and credential isolation", async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), "harwest-models-"));
  const restore = useTestProvider();
  try {
    process.env.SAMPLE_API_KEY = "first-test-credential";
    let calls = 0;
    const request = async () => models("model-" + ++calls);
    const load = (refresh = false) =>
      discoverModels("sample", request, { cacheDir, refresh });
    expect((await load()).ids).toEqual(["model-1"]);
    expect((await load()).source).toContain("Cached");
    expect(calls).toBe(1);
    expect((await load(true)).ids).toEqual(["model-2"]);

    const path = join(cacheDir, (await readdir(cacheDir))[0]!);
    const record = await Bun.file(path).json();
    expect(Object.keys(record).sort()).toEqual(["ids", "savedAt"]);
    await writeFile(
      path,
      JSON.stringify({ ...record, savedAt: Date.now() - 86_400_001 }),
    );
    const failed = await discoverModels(
      "sample",
      async () =>
        new Response(null, {
          status: 429,
          headers: { "Retry-After": "60" },
        }),
      { cacheDir },
    );
    expect(failed.ids).toEqual(["model-2"]);
    expect(failed.source).toContain("Expired cache");
    expect(failed.source).toContain("429");
    expect((await load()).ids).toEqual(["model-3"]);

    process.env.SAMPLE_API_KEY = "second-test-credential";
    expect((await load()).ids).toEqual(["model-4"]);
    expect((await readdir(cacheDir)).length).toBe(2);
  } finally {
    restore();
    await rm(cacheDir, { recursive: true, force: true });
  }
});

const endpoint = { url: "https://sample.example/v1/models", timeoutMs: 1000 };

test("a timeout and temporary outage can recover on the last attempt", async () => {
  let attempts = 0;
  const result = await fetchCatalog(async () => {
    attempts++;
    if (attempts === 1) throw new DOMException("timeout", "TimeoutError");
    if (attempts === 2) return new Response(null, { status: 503 });
    return models("recovered");
  }, endpoint);

  expect(attempts).toBe(3);
  expect(result).toEqual({ data: { data: [{ id: "recovered" }] } });
});

test("authentication errors stop immediately without leaking the response", async () => {
  let attempts = 0;
  const result = await fetchCatalog(
    async () => {
      attempts++;
      return new Response("sensitive details", { status: 401 });
    },
    { ...endpoint, credential: "SAMPLE_API_KEY" },
  );

  expect(attempts).toBe(1);
  expect(result).toEqual({ error: "Invalid SAMPLE_API_KEY (HTTP 401)" });
});

test("repeated timeouts stop after three attempts", async () => {
  let attempts = 0;
  const result = await fetchCatalog(async () => {
    attempts++;
    throw new DOMException("timeout", "TimeoutError");
  }, endpoint);

  expect(attempts).toBe(3);
  expect(result).toEqual({ error: "Request timed out" });
});

test("cancelling a retry prevents the next request", async () => {
  const controller = new AbortController();
  let attempts = 0;
  const pending = fetchCatalog(
    async () => {
      attempts++;
      setTimeout(() => controller.abort(), 10);
      return new Response(null, { status: 503 });
    },
    { ...endpoint, signal: controller.signal },
  );

  await expect(pending).rejects.toThrow();
  expect(attempts).toBe(1);
});

test("Google discovery caches only complete, deduplicated pages", async () => {
  const restore = setTestEnv({ GEMINI_API_KEY: "google-test" });
  const cacheDir = await mkdtemp(join(tmpdir(), "harwest-pages-"));
  const entry = (id: string) => ({
    name: "models/" + id,
    supportedGenerationMethods: ["generateContent"],
  });
  const urls: string[] = [];
  let fail = false;
  try {
    const load = (refresh = false) =>
      discoverModels(
        "google",
        async (url) => {
          urls.push(url);
          if (!new URL(url).search)
            return Response.json({
              models: [entry("b")],
              nextPageToken: "a+/=",
            });
          if (fail) return new Response(null, { status: 403 });
          return Response.json({ models: [entry("a"), entry("b")] });
        },
        { cacheDir, refresh },
      );
    expect((await load()).ids).toEqual(["a", "b"]);
    expect(new URL(urls[1]!).searchParams.get("pageToken")).toBe("a+/=");
    fail = true;
    const failed = await load(true);
    expect(failed.issue).toContain("403");
    expect(failed.ids).toEqual(["a", "b"]);
    expect((await load()).ids).toEqual(["a", "b"]);
    expect(urls).toHaveLength(4);
  } finally {
    restore();
    await rm(cacheDir, { recursive: true, force: true });
  }
});

test("Anthropic follows last_id even on filtered pages and rejects cursor loops", async () => {
  const restore = setTestEnv({ ANTHROPIC_API_KEY: "anthropic-test" });
  try {
    for (const repeat of [false, true]) {
      const urls: string[] = [];
      const result = await discoverModels(
        "anthropic",
        async (url) => {
          urls.push(url);
          if (urls.length === 1 || (repeat && urls.length === 2))
            return Response.json({
              data: [{ id: "image" }],
              has_more: true,
              last_id: "image",
            });
          return models("chat");
        },
        { cacheDir: false },
      );
      expect(result.ids).toEqual(repeat ? [] : ["chat"]);
      expect(urls).toHaveLength(2);
      expect(new URL(urls[1]!).searchParams.get("after_id")).toBe("image");
      if (repeat) expect(result.issue).toBeDefined();
    }
  } finally {
    restore();
  }
});
