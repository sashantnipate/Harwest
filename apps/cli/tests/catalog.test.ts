import { expect, test } from "bun:test";
import { discoverModels, runAgent } from "@harwest/core";

test("direct catalogs and prompts stay on each provider's host", async () => {
  const original = fetch;
  const saved = { ...process.env };
  const urls: string[] = [];
  try {
    process.env.GEMINI_API_KEY = "google-test";
    process.env.ANTHROPIC_API_KEY = "claude-test";
    process.env.OPENAI_API_KEY = "openai-test";
    const request = async (url: string, options: RequestInit) => {
      url = String(url);
      urls.push(url);
      const headers = new Headers(options.headers);
      if (!options.body) expect(options.redirect).toBe("error");
      if (url.startsWith("https://api.openai.com/")) {
        expect(headers.get("authorization")).toBe("Bearer openai-test");
        return Response.json({
          data: [{ id: "sample-chat" }, { id: "sample-image-1" }],
        });
      }
      if (url.startsWith("https://api.anthropic.com/")) {
        expect(headers.get("x-api-key")).toBe("claude-test");
        if (!options.body)
          return Response.json({ data: [{ id: "claude-test" }] });
        expect(
          JSON.parse(String(options.body)).messages[0].content[0].text,
        ).toBe("Hello");
        return Response.json({
          id: "msg_test",
          type: "message",
          role: "assistant",
          model: "claude-test",
          content: [{ type: "text", text: "Claude reply" }],
          stop_reason: "end_turn",
          usage: { input_tokens: 1, output_tokens: 2 },
        });
      }
      expect(headers.get("x-goog-api-key")).toBe("google-test");
      if (!options.body)
        return Response.json({
          models: [
            {
              name: "models/gemini-test",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/embed",
              supportedGenerationMethods: ["embedContent"],
            },
          ],
        });
      expect(JSON.parse(String(options.body)).contents[0].parts[0].text).toBe(
        "Hello",
      );
      return Response.json({
        candidates: [
          {
            index: 0,
            finishReason: "STOP",
            content: { role: "model", parts: [{ text: "Gemini reply" }] },
          },
        ],
      });
    };
    globalThis.fetch = request as unknown as typeof fetch;
    const catalog = await discoverModels("openai", fetch, { cacheDir: false });
    expect(catalog.ids).toEqual(["sample-chat"]);
    expect(
      (await discoverModels("anthropic", fetch, { cacheDir: false })).ids,
    ).toEqual(["claude-test"]);
    expect(
      (await discoverModels("google", fetch, { cacheDir: false })).ids,
    ).toEqual(["gemini-test"]);
    const agent = { name: "assistant", instructions: "Be helpful" };
    const claude = await runAgent(
      { ...agent, provider: "anthropic", model: "claude-test" },
      "Hello",
    );
    const gemini = await runAgent(
      { ...agent, provider: "google", model: "gemini-test" },
      "Hello",
    );
    expect(claude.text).toBe("Claude reply");
    expect(gemini.text).toBe("Gemini reply");
    expect(urls).toEqual([
      "https://api.openai.com/v1/models",
      "https://api.anthropic.com/v1/models",
      "https://generativelanguage.googleapis.com/v1beta/models",
      "https://api.anthropic.com/v1/messages",
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent",
    ]);
  } finally {
    globalThis.fetch = original;
    for (const key of [
      "GEMINI_API_KEY",
      "ANTHROPIC_API_KEY",
      "OPENAI_API_KEY",
    ]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});
