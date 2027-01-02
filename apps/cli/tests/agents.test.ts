import { expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { agentTest } from "./agent-fixture";
import { join } from "node:path";

agentTest("verbose terminal shows a single themed row per step", async ({ cli, terminal }) => {
  await cli("init", ".", "--provider", "openai", "--model", "example");
  await cli("create", "agent", "writer");
  const { out, err } = await terminal("run", "writer", "Hello", "--verbose");
  expect(err).toBe("");
  expect(out).toContain("38;2;255;196;36m◆ writer");
  expect(out).toContain("38;2;99;226;172m✓");
  const lines = Bun.stripANSI(out);
  for (const name of ["Prepare agent", "Configure provider", "Generate reply"]) {
    expect(lines.split(name)).toHaveLength(2);
  }
  expect(lines).toContain("└─ Reply  example");
  expect(lines.trimEnd()).toEndWith("Hello back!");
});

agentTest(".env fills only missing credentials", async ({ cli, cwd }) => {
  expect((await cli("init", "demo")).created).toBe(true);
  const path = join(cwd, "demo", "agents", "writer.yaml");
  const agent = "name: writer\ninstructions: Test\nprovider: openai\nmodel: example\n";
  const run = () => cli("run", "writer", "Hello", "--project", "demo");

  await writeFile(path, agent + "apiKeyEnv: HARWEST_TEST_FILE_KEY\n");
  expect((await run()).error).toContain("Set HARWEST_TEST_FILE_KEY");

  await writeFile(
    join(cwd, ".env"),
    "HARWEST_TEST_FILE_KEY=direct-test-key\nTEST_AGENT_KEY=invalid\n",
  );
  expect((await run()).text).toBe("Hello back!");

  await writeFile(path, agent + "apiKeyEnv: TEST_AGENT_KEY\n");
  expect((await run()).text).toBe("Hello back!");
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
      "test-model",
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

agentTest("model namespaces survive creation and reload", async ({ cli }) => {
  const setup = await cli("init", "render", "--provider", "openai", "--model", "team/chat");
  expect(setup.created).toBe(true);
  const target = ["--project", "render"];
  const created = await cli(
    "create", "agent", "writer", ...target,
  );
  expect(created.model).toBe("team/chat");
  expect((await cli("list", "agents", ...target)).agents).toEqual([
    { name: "writer", provider: "openai", model: "team/chat" },
  ]);
});

agentTest(
  "agents accept explicit overrides and invalid files report errors",
  async ({ cli, cwd }) => {
    expect((await cli("init", "render", "--provider", "OpenAI")).created).toBe(
      true,
    );

    const target = ["--project", "render"];
    const created = await cli("create", "agent", "helper", ...target);

    await writeFile(
      join(cwd, created.path),
      "name: helper\ninstructions: Test\nmodel: team/test-model\n",
    );
    expect((await cli("list", "agents", ...target)).agents[0].model).toBe(
      "team/test-model",
    );
    expect(await cli("run", "helper", "Hello", ...target)).toMatchObject({
      provider: "openai",
      model: "team/test-model",
      text: "Hello back!",
    });
    expect(
      (
        await cli(
          "run",
          "helper",
          "Hello",
          "--provider",
          "anthropic",
          "--model",
          "test",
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
