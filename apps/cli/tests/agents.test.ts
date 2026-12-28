import { expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { agentTest } from "./agent-fixture";
import { join } from "node:path";
import { editLine } from "../src/ui/line-editor";
import { providerChoices } from "../src/ui/prompts";

test("the first provider choice skips setup or inherits the workspace", () => {
  const choices = providerChoices();
  expect(choices.map((item) => item.title)).toEqual([
    "Skip",
    "OpenAI",
    "Anthropic",
    "Google",
    "Mistral",
    "Other OpenAI-compatible provider",
  ]);
  expect(choices.map((item) => item.id)).toEqual([
    undefined,
    "openai",
    "anthropic",
    "google",
    "mistral",
    undefined,
  ]);
  expect(providerChoices("google")[0]).toEqual({
    title: "Use workspace default (Google)",
    id: undefined,
  });
});

test("Backspace edits the character left of the cursor and stops at the start", () => {
  const text = [..."rendxer"];
  const cursor = editLine(text, 5, "\x7f", { name: "backspace" });
  expect(cursor).toBe(4);
  expect(text.join("")).toBe("render");
  expect(editLine(text, 0, "\b", { name: "backspace" })).toBe(0);
  expect(text.join("")).toBe("render");
});

agentTest(
  "init preserves defaults and agents inherit them without copying",
  async ({ cli, cwd }) => {
    const selected = ["--project", "selected"];
    await cli(
      "init",
      "selected",
      "--provider",
      "openai",
      "--model",
      "sample-chat",
    );
    await cli("init", "selected", "--provider", "google", "--model", "other");
    const agent = await cli("create", "agent", "writer", ...selected);
    expect(agent.model).toBe("sample-chat");
    expect(await Bun.file(join(cwd, agent.path)).text()).not.toContain(
      "model:",
    );
    expect((await cli("list", "agents", ...selected)).agents[0].model).toBe(
      "sample-chat",
    );
    await cli("run", "writer", "Hello", ...selected);
    expect((await Bun.file(join(cwd, "request.json")).json()).model).toBe(
      "sample-chat",
    );
    const alternate = await cli(
      "create",
      "agent",
      "other",
      ...selected,
      "--provider",
      "google",
    );
    expect(alternate.model).toBeNull();
  },
);

agentTest(
  "agent key overrides workspace key while inheriting OpenAI provider and model",
  async ({ cli, cwd, setKey }) => {
    setKey("");
    await cli("init", "render");
    const root = join(cwd, "render");
    await writeFile(
      join(root, "harwest.yaml"),
      "defaultProvider: openai\ndefaultModel: sample-chat\napiKeyEnv:\n  openai: TEST_WORKSPACE_KEY\n",
    );
    const path = join(root, "agents", "helper.yaml");
    const agent = "name: helper\ninstructions: Help\n";
    const run = () => cli("run", "helper", "Hello", "--project", "render");
    await writeFile(path, agent + "apiKeyEnv: TEST_AGENT_KEY\n");
    expect(await run()).toMatchObject({
      provider: "openai", model: "sample-chat", text: "Hello back!",
    });
    await writeFile(path, agent + "apiKeyEnv:\n  openai: TEST_AGENT_KEY\n");
    expect((await run()).text).toBe("Hello back!");
    await writeFile(path, agent);
    expect((await run()).error).toContain("Check TEST_WORKSPACE_KEY");
    await writeFile(path, agent + "apiKeyEnv: invalid-name\n");
    expect((await run()).error).toContain("environment variable name");
  },
);

agentTest(
  "OpenAI requests use the selected model and redact authentication errors",
  async ({ cli, cwd, setKey }) => {
    expect((await cli("init", "render", "--provider", "OpenAI")).created).toBe(
      true,
    );

    const target = ["--project", "render"];
    expect(await cli("list", "agents", ...target)).toEqual({ agents: [] });

    const created = await cli(
      "create",
      "agent",
      "helper",
      ...target,
      "--model",
      "openai/test-model",
      "--instructions",
      "Be concise",
    );
    expect(created.name).toBe("helper");
    expect(await cli("list", "agents", ...target)).toEqual({
      agents: [{ name: "helper", provider: "openai", model: "test-model" }],
    });

    const reply = await cli("run", "helper", "Hello", ...target);
    expect(reply.error).toBeUndefined();
    expect(reply.text).toBe("Hello back!");
    expect(reply.usage).toEqual({ inputTokens: 8, outputTokens: 3 });
    const requests = await Bun.file(join(cwd, "request.json")).json();
    expect(requests.model).toBe("test-model");
    expect(requests.store).toBe(false);

    setKey("");
    expect((await cli("run", "helper", "Hello", ...target)).error).toContain(
      "OPENAI_API_KEY",
    );
    setKey("invalid");
    expect((await cli("run", "helper", "Hello", ...target)).error).toBe(
      "OpenAI request failed (HTTP 401). Check OPENAI_API_KEY.",
    );
    expect(JSON.stringify(requests)).toContain("Be concise");
    expect(JSON.stringify(requests)).toContain("Hello");
  },
);

agentTest(
  "workspace edits affect inherited agents and preserve explicit Mistral settings",
  async ({ cli, cwd }) => {
    expect((await cli("init", "render", "--provider", "OpenAI")).created).toBe(
      true,
    );

    const target = ["--project", "render"];
    const inherited = await cli("create", "agent", "assistant", ...target);
    expect(inherited.provider).toBe("openai");
    expect(inherited.model).toBeNull();
    const yaml = await Bun.file(join(cwd, inherited.path)).text();
    expect(yaml).not.toContain("provider:");
    expect(yaml).not.toContain("model:");

    await cli("create", "agent", "pinned", ...target, "--model", "sample-chat");

    const custom = await cli(
      "create",
      "agent",
      "custom",
      ...target,
      "--provider",
      "mistral",
      "--model",
      "mistral-small",
    );
    expect(custom.model).toBe("mistral-small");
    expect(custom.provider).toBe("mistral");
    expect((await cli("run", "custom", "Hello", ...target)).text).toBe(
      "Hello back!",
    );
    const request = await Bun.file(join(cwd, "request.json")).json();
    expect(request.model).toBe("mistral-small");

    await writeFile(
      join(cwd, "render", "harwest.yaml"),
      "version: 1\ndefaultProvider: anthropic\ndefaultModel: claude-test\n",
    );
    const updated = await cli("list", "agents", ...target);
    expect(updated.agents[0].provider).toBe("anthropic");
    expect(updated.agents[1].provider).toBe("mistral");
    expect(updated.agents[2]).toEqual({
      name: "pinned",
      provider: "openai",
      model: "sample-chat",
    });
    expect((await cli("run", "pinned", "Hello", ...target)).text).toBe(
      "Hello back!",
    );

    expect((await cli("run", "assistant", "Hello", ...target)).error).toContain(
      "ANTHROPIC_API_KEY",
    );
    expect(
      (
        await cli(
          "run",
          "assistant",
          "Hello",
          "--provider",
          "mistral",
          ...target,
        )
      ).error,
    ).toContain("Set a model");
  },
);

agentTest(
  "legacy IDs accept run overrides and invalid agent files report errors",
  async ({ cli, cwd }) => {
    expect((await cli("init", "render", "--provider", "OpenAI")).created).toBe(
      true,
    );

    const target = ["--project", "render"];
    const created = await cli("create", "agent", "helper", ...target);

    await writeFile(
      join(cwd, created.path),
      "name: helper\ninstructions: Test\nmodel: openai/test-model\n",
    );
    expect((await cli("list", "agents", ...target)).agents[0].model).toBe(
      "test-model",
    );
    expect(
      (
        await cli(
          "run",
          "helper",
          "Hello",
          "--model",
          "anthropic/test",
          ...target,
        )
      ).error,
    ).toContain("ANTHROPIC_API_KEY");
    expect((await cli("run", "../helper", "test", ...target)).error).toContain(
      "valid agent name",
    );

    await writeFile(
      join(cwd, created.path),
      "name: helper\ninstructions: 42\n",
    );
    expect((await cli("list", "agents", ...target)).error).toContain(
      "Instructions",
    );
  },
);
