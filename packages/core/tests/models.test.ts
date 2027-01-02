import { expect, test } from "bun:test";
import { parseAgent, resolveAgent } from "../src";

const agent = { name: "writer", instructions: "Write clearly." };
const workspace = { provider: "openai", model: "workspace-model" };

test("only previously validated agents can skip parsing", () => {
  const parsed = parseAgent(agent);
  expect(parseAgent(parsed)).toBe(parsed);
  expect(() => parseAgent(Object.freeze({ ...parsed, instructions: "" }))).toThrow("Instructions");
});

test("a parsed agent keeps the full model ID through resolution", () => {
  const saved = parseAgent({ ...agent, model: "team/test-model" });
  expect(resolveAgent({ ...saved }, workspace)).toMatchObject({
    provider: "openai",
    model: "team/test-model",
  });
});

test("run flags override agent settings and workspace defaults", () => {
  const writer = { ...agent, model: "agent-model" };
  expect(resolveAgent(agent, workspace).model).toBe("workspace-model");
  expect(resolveAgent(writer, workspace).model).toBe("agent-model");
  expect(resolveAgent(writer, workspace, { model: "once" }).model).toBe("once");
});

test("choosing a provider alone leaves the model unset", () => {
  for (const provider of ["openai", "google", "anthropic"]) {
    expect(resolveAgent(agent, { provider }).model).toBeUndefined();
  }
});

test("switching providers drops the previous model", () => {
  const writer = { ...agent, model: "agent-model" };
  const result = resolveAgent(writer, workspace, { provider: "mistral" });
  expect(result.model).toBeUndefined();
});

test("a model never selects or overrides the provider", () => {
  const model = "openai/example";
  expect(parseAgent({ ...agent, model }).provider).toBeUndefined();
  expect(resolveAgent(agent, "acme", { model })).toMatchObject({
    provider: "acme",
    model,
  });
});

test("namespaced overrides stay on the compatible endpoint", () => {
  const defaults = { provider: "acme" };
  const selected = resolveAgent(agent, defaults, { model: "org/chat" });
  expect(selected.provider).toBe("acme");
  expect(selected.model).toBe("org/chat");
});

test("invalid model IDs still fail validation", () => {
  expect(() => parseAgent({ ...agent, model: "bad id" })).toThrow("valid model ID");
});
