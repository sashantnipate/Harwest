# @harwest/cli

Run these from the workspace root with Bun. On Windows PowerShell use bun.cmd if needed.

```sh
bun run cli preview
bun run cli init
bun run cli create agent reviewer --instructions "Review code for bugs."
```

Setup creates harwest/harwest.yaml and harwest/agents/. Creating an agent writes an editable YAML file. Existing files are preserved. Agent execution is still planned.

The built-in pixel art appears in interactive terminals on setup, agent creation, help and server startup. Below 36 columns it uses a compact title. In CI, redirected output, dumb terminals and NO_COLOR mode, automatic banners are hidden and preview prints HARWEST. No image files or install scripts are needed.
