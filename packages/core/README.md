# @harwest/core

Harwest uses the AI SDK to send prompts directly to the selected provider.
Core reads workspace files for the CLI and SDK. The CLI handles scaffolding. Core manages its own model cache. The package owns provider
credentials, model selection and execution.

## Finding your way around

| File | Responsibility |
| --- | --- |
| `errors.ts` | Defines errors suitable for CLI output. |
| `sdk.ts` | Shared CLI and backend entry point, workspace execution and progress events. |
| `workspace/load.ts` | Reads and validates workspace defaults and agent YAML. |
| `index.ts` | Exports the functions used by the CLI. |
| `agents/agent.ts` | Validates agent names and instructions. |
| `agents/models.ts` | Validates provider names and literal model IDs. |
| `agents/resolve.ts` | Applies workspace, agent and run settings. |
| `agents/credentials.ts` | Validates credential variable names and mappings. |
| `providers/providers.ts` | Configures API endpoints, credentials and AI SDK clients. |
| `agents/run.ts` | Sends one prompt and returns text, elapsed time and token counts. |
| `catalog/catalog.ts` | Lists public text models from Vercel AI Gateway for the picker and exposes provider discovery separately. |
| `catalog/catalog-http.ts` | Handles lookup timeouts, retry delays, cancellation and HTTP errors. |
| `catalog/model-cache.ts` | Stores successful lists for 24 hours and preserves the last list if refresh fails. |

```mermaid
flowchart LR
  CLI -->|Pick a model| Catalog[catalog.ts]
  Catalog --> Cache[model-cache.ts]
  Catalog --> HTTP[catalog-http.ts]
  HTTP --> Public[Vercel AI Gateway public catalog]
  CLI -->|Run an agent| Run[run.ts]
  Run --> Resolve[resolve.ts]
  Resolve --> Agent[agent.ts]
  Resolve --> Models[models.ts]
  Run --> Providers[providers.ts]
  Providers --> SDK[AI SDK client]
```

A run uses the model flag, agent model or matching workspace model, in that
order. There is no built-in model fallback. Set the provider separately.

See the [CLI guide](../../apps/cli/README.md) for environment variables.
Run `bun test packages/core apps/cli/tests` for local tests with mocked API calls.
