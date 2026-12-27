import { expect, test } from "bun:test";
import { discoverModels, runAgent } from "../src";
import { setTestEnv, useTestProvider } from "./fixtures";

const agent = {
  name: "writer",
  instructions: "Be concise",
  provider: "sample",
  model: "example",
};

test("a missing endpoint is reported before sending the prompt", async () => {
  const restore = setTestEnv({ SAMPLE_BASE_URL: "" });
  try {
    await expect(runAgent(agent, "Hello")).rejects.toThrow("SAMPLE_BASE_URL");
  } finally {
    restore();
  }
});

test("empty and failed lookups never invent account models", async () => {
  const restore = useTestProvider();
  try {
    const responses = [
      Response.json({ data: [] }),
      new Response(null, { status: 401 }),
    ];
    for (const response of responses) {
      const result = await discoverModels("sample", async () => response, {
        cacheDir: false,
      });
      expect(result.ids).toEqual([]);
      expect(result.issue).toMatch(/No text models|HTTP 401/);
    }
  } finally {
    restore();
  }
});

test("missing credentials allow manual entry and block execution", async () => {
  const restore = setTestEnv({
    SAMPLE_BASE_URL: "https://sample.example/v1",
    SAMPLE_API_KEY: "",
  });
  try {
    let sent = false;
    const result = await discoverModels("sample", async () => {
      sent = true;
      throw Error();
    });
    expect(sent).toBe(false);
    expect(result.ids).toEqual([]);
    expect(result.issue).toContain("SAMPLE_API_KEY");
    await expect(runAgent(agent, "Hello")).rejects.toThrow("SAMPLE_API_KEY");
  } finally {
    restore();
  }
});
