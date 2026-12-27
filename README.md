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

The [core package](./packages/core/README.md) validates agents, resolves models and runs prompts. Run `bun run check` to type-check the repository and run the tests.
