import { expect, test } from "bun:test";
import { discoverModels, runAgent } from "../src";
import { setTestEnv } from "./fixtures";

const agent = {
  name: "helper",
  instructions: "Be helpful",
  model: "org/model",
};

function chatReply(model: string, content = "OK") {
  return Response.json({
    id: "test",
    object: "chat.completion",
    model,
    created: 1,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  });
}

test("compatible endpoints keep credentials separate and preserve model namespaces", async () => {
  const restore = setTestEnv({
    FIRST_BASE_URL: "https://first.example/v1",
    FIRST_API_KEY: "first-key",
    MY_SECOND_KEY: "mapped-key",
    SECOND_BASE_URL: "https://second.example/v1/",
    SECOND_API_KEY: "second-key",
  });
  const original = globalThis.fetch;
  const calls: string[] = [];

  async function request(url: string | URL | Request, init?: RequestInit) {
    const auth = new Headers(init?.headers).get("authorization");
    const model = init?.body ? JSON.parse(String(init.body)).model : "list";
    calls.push(`${url} ${auth} ${model}`);
    return init?.body
      ? chatReply(model)
      : Response.json({ data: [{ id: agent.model }] });
  }

  try {
    globalThis.fetch = Object.assign(request, original);
    const catalog = await discoverModels("second", fetch, { cacheDir: false });
    expect(catalog.ids).toEqual([agent.model]);

    for (const provider of ["first", "second"]) {
      const reply = await runAgent({ ...agent, provider }, "Hello");
      expect(reply.text).toBe("OK");
    }

    await runAgent({ ...agent, provider: "first", apiKeyEnv: "FIRST_API_KEY" }, "Hello", {
      override: { provider: "second", model: agent.model },
      workspace: { apiKeyEnv: { Second: "MY_SECOND_KEY" } },
    });
    expect(calls).toEqual([
      "https://second.example/v1/models Bearer second-key list",
      "https://first.example/v1/chat/completions Bearer first-key org/model",
      "https://second.example/v1/chat/completions Bearer second-key org/model",
      "https://second.example/v1/chat/completions Bearer mapped-key org/model",
    ]);
  } finally {
    globalThis.fetch = original;
    restore();
  }
});

test("remote HTTP endpoints are rejected before sending credentials", async () => {
  const restore = setTestEnv({ SAMPLE_BASE_URL: "http://sample.example" });
  try {
    await expect(
      runAgent({ ...agent, provider: "sample" }, "Hello"),
    ).rejects.toThrow("SAMPLE_BASE_URL");
  } finally {
    restore();
  }
});

for (const failure of ["timeout", "blank"]) {
  test(
    "provider response reports " + failure + " without exposing request data",
    async () => {
      const restore = setTestEnv({
        SAMPLE_API_KEY: "test-key",
        SAMPLE_BASE_URL: "https://sample.example/v1",
      });
      const original = globalThis.fetch;
      try {
        globalThis.fetch = Object.assign(async () => {
          if (failure === "timeout")
            throw new DOMException("private request", "TimeoutError");
          return chatReply(agent.model, "   ");
        }, original);
        await expect(
          runAgent({ ...agent, provider: "sample" }, "Hello"),
        ).rejects.toThrow(
          failure === "timeout" ? "timed out" : "No text returned",
        );
      } finally {
        globalThis.fetch = original;
        restore();
      }
    },
  );
}

test("Google uses only Gemini by default and respects workspace key names", async () => {
  const restore = setTestEnv({
    GEMINI_API_KEY: "",
    GOOGLE_API_KEY: "unused",
    GOOGLE_GENERATIVE_AI_API_KEY: "unused",
    MY_PERSONAL_KEY: "",
  });
  try {
    const google = { ...agent, provider: "google", model: "example" };
    const list = await discoverModels("google", fetch, { cacheDir: false });
    expect(list.issue).toBe("Missing GEMINI_API_KEY");
    process.env.GEMINI_API_KEY = "default";
    const workspace = { apiKeyEnv: { google: "MY_PERSONAL_KEY" } };
    await expect(runAgent(google, "Hello", { workspace })).rejects.toThrow(
      "Set MY_PERSONAL_KEY",
    );
  } finally {
    restore();
  }
});

test("compatible endpoints cannot claim built-in Google credentials", async () => {
  const restore = setTestEnv({
    GEMINI_BASE_URL: "https://other.example/v1",
    GOOGLE_GENERATIVE_AI_BASE_URL: "https://other.example/v1",
    GOOGLE_GENERATIVE_AI_API_KEY: "google-only",
    GOOGLE_API_KEY: "google-only",
    SAMPLE_BASE_URL: "https://other.example/v1",
    GEMINI_API_KEY: "google-only",
  });
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = Object.assign(async () => {
      calls++;
      return chatReply(agent.model);
    }, original);
    for (const provider of ["gemini", "google-generative-ai"]) {
      const list = await discoverModels(provider, fetch, { cacheDir: false });
      expect(list.issue).toContain("reserved");
      await expect(runAgent({ ...agent, provider }, "Hello")).rejects.toThrow(
        "reserved",
      );
    }
    const sample = { ...agent, provider: "sample" };
    for (const key of [
      "GEMINI_API_KEY",
      "GOOGLE_API_KEY",
      "GOOGLE_GENERATIVE_AI_API_KEY",
    ]) {
      const workspace = { apiKeyEnv: { sample: key } };
      await expect(runAgent(sample, "Hello", { workspace })).rejects.toThrow(
        "reserved",
      );
      await expect(
        runAgent({ ...sample, apiKeyEnv: key }, "Hello"),
      ).rejects.toThrow("reserved");
    }
    expect(calls).toBe(0);
  } finally {
    globalThis.fetch = original;
    restore();
  }
});
