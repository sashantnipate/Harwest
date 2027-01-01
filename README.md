<p align="center">
  <img src="./assets/harwest.svg" width="216" alt="Harwest pixel mascot and wordmark">
</p>

<p align="center">A CLI-first backend framework for workflows and AI agents, built with Bun and TypeScript.</p>

## Run locally

From the repository root, use Bun 1.5.0 to install dependencies and create a sample workspace.

```sh
bun install --frozen-lockfile
bun run harwest --help
bun run harwest init demo --json
bun run harwest create agent assistant --project demo --json
bun run harwest list agents --project demo
```

To create your own workspace, run `bun run harwest init`. The default folder is `Harwest`. See the [CLI guide](./apps/cli/README.md) for agent creation, provider keys and model selection. Keep credentials in your shell or a local `.env` file.

The [core package](./packages/core/README.md) validates agents, resolves models and runs prompts.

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
dependencies into `dist/harwest.mjs`. Rebuild after changing the source.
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
