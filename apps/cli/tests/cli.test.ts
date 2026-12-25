import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

function run(cwd: string, ...args: string[]) {
  const proc = Bun.spawnSync([process.execPath, join(import.meta.dir, "../src/index.ts"), ...args], { cwd });
  return { code: proc.exitCode, out: proc.stdout.toString(), err: proc.stderr.toString() };
}

test("piped output is plain and preview rejects obsolete image paths", () => {
  const cwd = import.meta.dir;
  expect(run(cwd, "preview").out.trim()).toBe("HARWEST");
  expect(run(cwd, "preview", "missing.png").code).toBe(1);
  expect(run(cwd, "--help").out).toStartWith("Usage: harwest");
});

test("invalid commands and arguments report errors on stderr", () => {
  for (const [args, message] of [
    [["unknown"], "Unknown command: unknown"],
    [["init", "extra"], "Usage: harwest init"],
    [["create", "workflow"], "Usage: harwest create agent"],
    [["create", "agent", "reviewer", "--instructions"], "Usage: harwest create agent"],
  ] as const) {
    const result = run(import.meta.dir, ...args);
    expect(result.code).toBe(1);
    expect(result.out).toBe("");
    expect(result.err).toStartWith(message);
  }
});

test("setup and creation preserve existing files and quote user input", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "harwest-cli-"));
  try {
    expect(run(cwd, "create", "agent", "reviewer").code).toBe(1);
    expect(run(cwd, "init").code).toBe(0);
    const config = join(cwd, "harwest", "harwest.yaml");
    await writeFile(config, "# custom");
    const repeated = run(cwd, "init");
    expect(repeated.code).toBe(0);
    expect(repeated.out).toContain("Keeping existing");
    expect(await Bun.file(config).text()).toBe("# custom");
    expect(run(cwd, "create", "agent", "../escape").code).toBe(1);
    const prompt = 'Review: "code"\n# preserve';
    const result = run(cwd, "create", "agent", "reviewer", "--instructions", prompt);
    expect(result.code).toBe(0);
    expect(result.out).not.toContain("\x1b");
    expect(run(cwd, "create", "agent", "reviewer").code).toBe(1);
    const file = Bun.file(join(cwd, "harwest", "agents", "reviewer.yaml"));
    expect(Bun.YAML.parse(await file.text())).toEqual({ name: "reviewer", instructions: prompt });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
