<p align="center">
  <img src="./assets/harwest.svg" width="216" alt="Harwest pixel mascot and wordmark">
</p>

<p align="center">A CLI-first backend framework for workflows and AI agents, built with Bun and TypeScript.</p>

## Run locally

From the repository root, use Bun 1.5.0 to install dependencies and create a sample workspace.

```sh
bun install --frozen-lockfile
bun run harwest --help
bun run harwest init demo --provider openai --model gpt-4o --json
bun run harwest create agent assistant --project demo --json
bun run harwest list agents --project demo
```

To create your own workspace, run `bun run harwest init`. The default folder is `Harwest`. See the [CLI guide](./apps/cli/README.md) for agent creation, provider keys and model selection. Keep credentials in your shell or a local `.env` file.

The [core package](./packages/core/README.md) validates agents, resolves models and runs prompts.

## Try the offline demo

Run these commands from the repository root. The [demo](examples/quickstart/demo.mjs)
uses the packaged SDK and simulates provider responses without an API key.

```sh
bun run pack:cli
npm install --prefix examples/quickstart --offline --ignore-scripts --no-package-lock --no-audit --no-fund
node examples/quickstart/demo.mjs
```

Append `short` for a truncated reply, `slow` for a delayed progress update,
or `busy` for an HTTP 429 error. The error example exits with code 1.

## Run an agent in your backend

Install the [local archive](#try-the-npm-package-locally) in your server project.
Set `OPENAI_API_KEY` in the server environment for the demo above. The SDK
uses the process environment. Load any local `.env` file in your application.

```js
import { createHarwest } from "harwest";

const harwest = createHarwest({ workspace: "./demo" });
const result = await harwest.run("assistant", "Hello");
console.log(result.text);
```

The workspace path is relative to the server's working directory. Each call
reads `harwest.yaml` and `agents/assistant.yaml`. Explicit `override` settings
take priority over agent settings, then workspace defaults. Changing providers
discards models belonging to the previous provider. Use trusted configurations.

For an agent defined in code, pass the object to the same method. Omitting
the workspace for an inline agent avoids reading files.

```js
const harwest = createHarwest();
const agent = {
  name: "assistant", instructions: "Write clearly.",
  provider: "openai", model: "gpt-4o",
};
const result = await harwest.run(agent, "Hello", { timeoutMs: 30_000 });
```

The default provider timeout is 120 seconds. Pass an `AbortSignal` as
`signal` to cancel a request. Check `result.finishReason` before using the text.
`length` means the model reached a token limit. `durationMs` measures generation
and `totalDurationMs` includes setup and progress callbacks.
Provider request errors include `provider`, `step`, and HTTP `status` when known.
`retryable` flags potentially temporary failures. The host decides whether to retry.

## Show progress from a background function

Call `run()` inside your existing background function. Your runtime owns
durability, retries and job identity. Harwest returns the answer and keeps
no job registry. The optional adapter can save events, forward them to a
frontend, or both. Here `job`, `saveEvent` and `publish` come from your app.

```js
const harwest = createHarwest({ workspace: "./demo" });

async function handleMessage(job) {
  const result = await harwest.run("assistant", job.message, {
    async adapter(event) {
      await saveEvent(job.id, event);
      await publish(job.id, event);
    },
  });
  return result.text;
}
```

Each event includes the agent name, a timestamp in milliseconds and a
`runId` unique to this call. Use it to distinguish concurrent calls in a
shared adapter. A retry gets a new ID.
The adapter receives `started`, then `step` updates for preparation, provider
setup and generation. Events omit the prompt, reply and stack traces.
Read the answer from the return value of `run()`. A
`failed` or `cancelled` event includes an error code and the call rejects.
Inline agent validation can emit `failed` without a preceding `started`.
Initialize run state on the first event you receive for each `runId`.
A workspace loading error can occur before the first step.

Harwest waits up to `adapterTimeoutMs` (default 1000) per asynchronous update.
It attempts later events even after a timeout. Pass the second argument of
`adapter(event, signal)` to cancellable writes. Use `onAdapterError(reason, event)`
to observe delivery problems. Late writes can still finish. For each `runId`,
only replace the current status if the incoming `sequence` is higher.
For runtime replays, use your host's deduplication or checkpoint facilities.
A per-call adapter overrides an adapter set on `createHarwest()`.

Keep provider keys on the server. Authenticate access to each job's events
and results. After a refresh the frontend can load saved events and resume
listening through your application's existing transport.

For CLI progress run `bun run harwest run assistant "Hello" --project demo --verbose`.
Redirecting stdout sends progress to stderr. `--json` suppresses progress.

## Verify changes

Run `bun run check` before pushing. It needs Bun, Node.js and npm. GitHub
Actions runs the same command on Ubuntu and Windows on every push and pull request.

- `bun test` runs the [CLI tests](apps/cli/tests) and [core tests](packages/core/tests) against the source.
- `bun run check:compat` packs the CLI and verifies that npm and Bun can each
  install the local archive and launch `harwest --version`. It also runs the
  CLI and agent workflows under Node.js and Bun with mocked provider requests.
- `bun run check` runs type checking and both suites. Nothing is published.

The Linux GitHub runner sets `HARWEST_ALL_MANAGERS=true` and checks pnpm and
Yarn in separate temporary projects too. Neither tool is required locally.

## Build the CLI

Run `bun run build` from the repository root to bundle the CLI, core and their
dependencies into `dist/harwest.mjs`. The build also emits `dist/agents.mjs` and SDK declarations. Rebuild after changing the source.
The generated file is ignored by Git. Building does not install or publish it.

Run the same file with either runtime.

```sh
node dist/harwest.mjs --help
bun dist/harwest.mjs --help
```

## Try the npm package locally

Run `bun run pack:cli` from the repository root. It rebuilds the CLI and uses
`npm pack` offline to create `dist/harwest-<version>.tgz`. The package stays
private. No npm login or publishing is involved.

In a separate project, use the actual path and version of the archive.

```sh
npm install --offline /path/to/harwest-0.1.0.tgz
npx --offline harwest --help
```
