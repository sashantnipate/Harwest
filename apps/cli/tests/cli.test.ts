import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliCommand } from "./cli-command";
import { version } from "../package.json";

// Allow for cold Bun startup on CI while bounding each child process.
function run(cwd: string, ...args: string[]) {
  return runWithInput(cwd, "\n", ...args);
}

function runWithInput(cwd: string, input: string, ...args: string[]) {
  const proc = Bun.spawnSync(
    [...cliCommand(), ...args],
    { cwd, timeout: 10000, stdin: Buffer.from(input) },
  );
  return {
    code: proc.exitCode,
    out: proc.stdout.toString(),
    err: proc.stderr.toString(),
  };
}

test("verbose reports steps on stderr and preserves JSON output", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "harwest-verbose-"));
  try {
    expect(run(cwd, "init", ".", "--json").code).toBe(0);
    expect(run(cwd, "create", "agent", "writer", "--json").code).toBe(0);
    const args = ["run", "writer", "Hello"];
    const normal = run(cwd, ...args, "--json", "--verbose");
    expect(normal.code).toBe(1);
    expect(JSON.parse(normal.err).error).toContain("defaultProvider");
    const verbose = run(cwd, ...args, "--verbose");
    expect(verbose.code).toBe(1);
    expect(verbose.err).toContain("✗ Prepare agent");
    expect(verbose.err.match(/Prepare agent/g)).toHaveLength(1);
    expect(verbose.err).not.toContain("\x1b");
    expect(verbose.err).not.toContain("Generate reply");
    expect(verbose.err).toContain(JSON.parse(normal.err).error);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 30_000);

test("the CLI reports the package version", () => {
  const result = run(import.meta.dir, "--version");
  expect(result.code).toBe(0);
  expect(result.out.trim()).toBe(version);
});

test("piped output is plain and preview rejects obsolete image paths", () => {
  const cwd = import.meta.dir;
  const preview = run(cwd, "preview").out;
  expect(preview.trimEnd().split("\n")).toHaveLength(18);
  expect(preview).not.toContain("\x1b");
  expect(run(cwd, "preview", "missing.png").code).toBe(1);
  expect(run(cwd, "--help").out).toStartWith("Usage: harwest");
}, 30_000);

test("subcommand help and parsing use the same flags", () => {
  const list = run(import.meta.dir, "list", "agents", "-h");
  expect(list.code).toBe(0);
  expect(list.out).toContain("--project");
  expect(list.out).not.toContain("--model");
  const invalid = run(import.meta.dir, "list", "agents", "--model", "demo");
  expect(invalid.code).toBe(1);
  expect(invalid.err.trim()).toBe(list.out.trim());

  const create = run(import.meta.dir, "create", "agent", "--help");
  expect(create.out).toContain("--instructions");
  expect(run(import.meta.dir, "list", "agents", "--", "--help").code).toBe(1);
}, 30_000);

test("invalid commands and arguments report errors on stderr", () => {
  for (const [args, message] of [
    [["unknown"], "Unknown command: unknown"],
    [["init", "one", "two"], "Usage: harwest init"],
    [["init", "../escape"], "Use a single project folder name"],
    [["init", "a\\b"], "Use a single project folder name"],
    [["create", "workflow"], "Usage: harwest create agent"],
    [
      ["create", "agent", "reviewer", "--instructions"],
      "Usage: harwest create agent",
    ],
  ] as const) {
    const result = run(import.meta.dir, ...args);
    expect(result.code).toBe(1);
    expect(result.out).toBe("");
    expect(result.err).toStartWith(message);
  }
}, 30_000);

test("setup and creation preserve existing files and quote user input", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "harwest-cli-"));
  try {
    expect(run(cwd, "create", "agent", "reviewer").code).toBe(1);
    const setup = run(cwd, "init");
    expect(setup.code).toBe(0);
    expect(setup.out).toStartWith(run(cwd, "preview").out + "Project name");
    expect(setup.out).toContain("[Harwest]");
    expect(setup.out).not.toContain("\x1b");
    expect(setup.out.match(/Project ready/g)).toHaveLength(1);
    expect(await readdir(cwd)).toEqual(["Harwest"]);
    expect((await readdir(join(cwd, "Harwest"))).sort()).toEqual([
      "agents",
      "harwest.yaml",
    ]);
    const config = join(cwd, "Harwest", "harwest.yaml");
    expect(await Bun.file(config).text()).toBe("version: 1\n");
    await writeFile(config, "# custom");
    const repeated = run(cwd, "init");
    expect(repeated.code).toBe(0);
    expect(repeated.out).toContain("Keeping existing");
    expect(await Bun.file(config).text()).toBe("# custom");
    expect(run(cwd, "create", "agent", "../escape").code).toBe(1);
    const prompt = 'Review: "code"\n# preserve';
    const result = run(
      cwd,
      "create",
      "agent",
      "reviewer",
      "--instructions",
      prompt,
    );
    expect(result.code).toBe(0);
    expect(result.out).toContain("Created agent reviewer");
    expect(result.out).toContain(join("Harwest", "agents", "reviewer.yaml"));
    expect(result.out).toContain(
      'harwest run reviewer "Hello" --provider <name> --model <id>',
    );
    expect(result.out).not.toContain("\x1b");
    expect(run(cwd, "create", "agent", "reviewer").code).toBe(1);
    const file = Bun.file(join(cwd, "Harwest", "agents", "reviewer.yaml"));
    expect(Bun.YAML.parse(await file.text())).toEqual({
      name: "reviewer",
      instructions: prompt,
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 30_000);

test("prompt accepts a custom name or ./ and preserves file collisions", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "harwest-cli-"));
  try {
    expect(runWithInput(cwd, "my-app\n", "init").code).toBe(0);
    expect(await readdir(cwd)).toEqual(["my-app"]);
    expect((await readdir(join(cwd, "my-app"))).sort()).toEqual([
      "agents",
      "harwest.yaml",
    ]);
    expect(runWithInput(cwd, "./\n", "init").code).toBe(0);
    expect((await readdir(cwd)).sort()).toEqual([
      "agents",
      "harwest.yaml",
      "my-app",
    ]);
    expect(run(cwd, "create", "agent", "local").code).toBe(0);
    expect(await Bun.file(join(cwd, "agents", "local.yaml")).exists()).toBe(
      true,
    );
    expect(
      run(cwd, "create", "agent", "reviewer", "--project", "my-app").code,
    ).toBe(0);
    expect(
      await Bun.file(join(cwd, "my-app", "agents", "reviewer.yaml")).exists(),
    ).toBe(true);
    await writeFile(join(cwd, "taken"), "keep");
    const failed = run(cwd, "init", "taken");
    expect(failed.code).toBe(1);
    expect(failed.out).not.toContain("Project ready");
    expect(await Bun.file(join(cwd, "taken")).text()).toBe("keep");
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 30_000);

test("only a JSON flag before the terminator changes error output", () => {
  const plain = run(import.meta.dir, "list", "--", "--json");
  expect(plain.err).toStartWith("Usage: harwest list");
  const malformed = run(import.meta.dir, "list", "--project", "--", "--json");
  expect(malformed.err).toStartWith("Usage: harwest list");
  const json = run(import.meta.dir, "list", "--json", "--", "--json");
  expect(JSON.parse(json.err).error).toStartWith("Usage: harwest list");
}, 30_000);

test("all follow-up commands quote the project as a literal", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "harwest-cli-"));
  const project = "demo $HOME";
  try {
    for (const result of [
      run(cwd, "init", project),
      run(cwd, "list", "agents", "--project", project),
      run(cwd, "create", "agent", "helper", "--project", project),
    ]) {
      expect(result.code).toBe(0);
      expect(result.out).toContain("--project 'demo $HOME'");
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 30_000);
