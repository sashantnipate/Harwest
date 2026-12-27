import { useTestProvider } from "./fixtures";
import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pickerModels } from "../src";

test("the picker only requests the public catalog, with or without a provider key", async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), "harwest-picker-"));
  const restore = useTestProvider();
  const calls: string[] = [];
  const text = { input: ["text"], output: ["text"] };

  const request = async (url: string, init: RequestInit) => {
    calls.push(url);
    expect(url).toBe("https://ai-gateway.vercel.sh/v1/models");
    expect(init.headers).toBeUndefined();
    expect(init.redirect).toBe("error");
    return Response.json({
      data: [
        { id: "sample/model-b", type: "language", modalities: text },
        { id: "sample/model-a", type: "language" },
        { id: "sample/model-b", type: "language" },
        { id: "sample/model-b-batch", type: "language" },
        { id: "sample/embedding", type: "embedding" },
        {
          id: "sample/image",
          type: "language",
          modalities: { input: ["text"], output: ["image"] },
        },
        { id: "sample/bad id", type: "language" },
        { id: "anthropic/claude-opus-4.6", type: "language" },
      ],
    });
  };

  try {
    const live = await pickerModels("sample", request, { cacheDir });
    expect(live.ids).toEqual(["model-a", "model-b"]);
    expect(live.issue).toBeUndefined();
    expect(live.source).toBe("Vercel AI Gateway catalog (live)");
    const claude = await pickerModels("anthropic", request, { cacheDir });
    expect(claude.ids).toEqual(["claude-opus-4-6"]);
    expect(claude.source).toBe("Vercel AI Gateway catalog (cached)");
    expect(calls).toHaveLength(1);

    delete process.env.SAMPLE_API_KEY;
    const refreshed = await pickerModels("sample", request, {
      cacheDir,
      refresh: true,
    });
    expect(refreshed.ids).toEqual(live.ids);
    expect(refreshed.issue).toBeUndefined();
    expect(calls).toHaveLength(2);
  } finally {
    restore();
    await rm(cacheDir, { recursive: true, force: true });
  }
});
