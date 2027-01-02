import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliCommand } from "./cli-command";

// Only these tests need a separate process to exercise SDK transport and CLI output.
interface TestWorkspace {
  cwd: string;
  cli: (...args: string[]) => Promise<Record<string, any>>;
  terminal: (...args: string[]) => Promise<{ out: string; err: string }>;
  setKey: (key: string) => void;
}

export function agentTest(
  name: string,
  run: (ctx: TestWorkspace) => Promise<void>,
) {
  test(
    name,
    async () => {
      const cwd = await mkdtemp(join(tmpdir(), "harwest-run-"));
      // Intercept the SDK transport in the child process. No network calls or real credentials.
      try {
        const preload = join(cwd, "mock-provider.mjs");
        await writeFile(
          preload,
          `
    import { writeFile } from "node:fs/promises";
    if (process.env.HARWEST_TEST_TTY === "1") {
      Object.defineProperty(process.stdout, "isTTY", { value: true });
      Object.defineProperty(process.stdout, "columns", { value: 80 });
    }
    globalThis.fetch = async (url, options) => {
      if (String(url) === "https://api.openai.com/v1/responses") {
        const auth = new Headers(options.headers).get("authorization");
        const body = JSON.parse(options.body);
        if (auth !== "Bearer direct-test-key") {
          return Response.json({error: "sensitive data"}, {status: 401});
        }
        await writeFile("request.json", JSON.stringify(body));
        return Response.json({
          status: "completed",
          output: [
            {id: "msg_1", type: "message", role: "assistant", status: "completed",
             content: [{type: "output_text", text: "Hello back!", annotations: []}]},
          ],
          usage: {input_tokens: 8, output_tokens: 3},
        });
      }

      if (String(url) !== "https://api.mistral.ai/v1/chat/completions") throw Error("Unexpected host");
      await writeFile("request.json", options.body);
      return Response.json({
        id: "test", object: "chat.completion", model: "mistral-small", created: 1,
        choices: [{index: 0, message: {role: "assistant", content: "Hello back!"}, finish_reason: "stop"}],
        usage: {prompt_tokens: 8, completion_tokens: 3, total_tokens: 11},
      });
    };
  `,
        );

        let openaiKey = "direct-test-key";

        async function launch(args: string[], terminal = false) {
          const child = Bun.spawn(
            [...cliCommand(preload), ...args],
            {
              cwd,
              stdout: "pipe",
              stderr: "pipe",
              stdin: "ignore",
              timeout: 15_000,
              env: {
                ...process.env,
                HARWEST_TEST_TTY: terminal ? "1" : "0",
                ...(terminal && { CI: "", NO_COLOR: "", TERM: "xterm", NO_MOTION: "1" }),
                ANTHROPIC_API_KEY: "",
                MISTRAL_API_KEY: "test-only",
                OPENAI_API_KEY: openaiKey,
                TEST_AGENT_KEY: "direct-test-key",
                TEST_WORKSPACE_KEY: "invalid",
              },
            },
          );
          const [code, out, err] = await Promise.all([
            child.exited,
            child.stdout.text(),
            child.stderr.text(),
          ]);
          return { code, out, err };
        }

        async function cli(...args: string[]) {
          const { code, out, err } = await launch([...args, "--json"]);
          if (code) {
            expect(out).toBe("");
            return JSON.parse(err);
          }
          return JSON.parse(out);
        }

        await run({
          cli,
          cwd,
          async terminal(...args) {
            const result = await launch(args, true);
            expect(result.code).toBe(0);
            return result;
          },
          setKey: (key) => {
            openaiKey = key;
          },
        });
      } finally {
        await rm(cwd, { recursive: true, force: true });
      }
    },
    60_000,
  );
}
