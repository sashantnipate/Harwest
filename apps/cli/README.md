# @harwest/cli

`src/index.ts` starts the CLI and `src/cli.ts` routes arguments. Add command handlers under `src/commands/` following the command path, such as `create/agent.ts` for `harwest create agent`. Keep filesystem operations in `src/project/`, terminal rendering in `src/ui/`, and top-level error handling in `src/errors/`. Run `bun test apps/cli/tests` from the workspace root.

Run these from the workspace root with Bun. On Windows PowerShell use bun.cmd if needed.

```sh
bun run cli preview
bun run cli init
bun run cli create agent reviewer --instructions "Review code for bugs."
```

Setup creates harwest/harwest.yaml and harwest/agents/. Creating an agent writes an editable YAML file. Existing files are preserved. Agent execution is still planned.

The built-in pixel art appears in interactive terminals on setup, agent creation, help and server startup. Below 36 columns it uses a compact title. In CI, redirected output, dumb terminals and NO_COLOR mode, automatic banners are hidden and preview prints HARWEST. No image files or install scripts are needed.
