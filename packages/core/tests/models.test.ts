import { expect, test } from "bun:test";
import { parseAgent, resolveAgent } from "../src";

const agent = { name: "writer", instructions: "Write clearly." };
const workspace = { provider: "openai", model: "workspace-model" };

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

test("combined model IDs must agree with the provider", () => {
  const saved = { ...agent, model: "openai/example" };
  expect(parseAgent(saved).model).toBe("example");
  expect(() => parseAgent({ ...saved, provider: "google" })).toThrow(
    "disagree",
  );
});

test("namespaced overrides stay on the compatible endpoint", () => {
  const defaults = { provider: "acme" };
  const selected = resolveAgent(agent, defaults, { model: "org/chat" });
  expect(selected.provider).toBe("acme");
  expect(selected.model).toBe("org/chat");
});

test("legacy combined IDs retain their provider in a compatible workspace", () => {
  const saved = resolveAgent(
    { ...agent, model: "openai/chat" },
    { provider: "acme" },
  );
  expect(saved.provider).toBe("openai");
  expect(saved.model).toBe("chat");
});
