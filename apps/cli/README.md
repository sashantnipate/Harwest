# Harwest CLI

Run these commands from the repository root. Use `bun.cmd` in PowerShell if script execution is disabled.

```sh
bun run cli --help
bun run cli init render
bun run cli create agent --project render
bun run cli list agents --project render
```

Setup asks for an optional default provider. Use the up and down arrows and press Enter to confirm. Choose Skip to decide later. After selecting a provider, pick a workspace model or choose **Configure later**. Harwest saves explicit choices as `defaultProvider` and `defaultModel` in `harwest.yaml`. Existing files are preserved. To change an existing workspace, edit these fields directly.

When creating an agent, press Enter to inherit workspace settings or select a different provider and model. Type to filter the text models from the [public Vercel AI Gateway catalog](https://ai-gateway.vercel.sh/v1/models). Browsing requires no API key. Harwest runs agents through the selected provider's direct API, which determines the model IDs and access it accepts. Choose **Enter custom model ID** to supply a provider-native ID. **Configure later** leaves the model unset.

The picker caches successful lookups for 24 hours in `~/.harwest/cache/models`.
Choose **Refresh models** to fetch the public catalog again. If the lookup fails,
the picker shows the reason and can use its last successful list.

### If a model returns HTTP 404 or 410

Catalog suggestions can be outdated. Check the exact model ID in your provider's
API example. OpenAI may use `gpt-4o` where the catalog shows `openai/gpt-4o`.
Other providers may require the full ID, including a prefix such as `nvidia/`.
Harwest sends manually entered IDs unchanged.

- **404** — Check the model ID and the API base URL for your provider.
- **410** — The endpoint may have been retired. Choose **Refresh models** and
  check which replacements your provider offers.

Choose **Enter custom model ID** during setup. For an existing project, update
`defaultModel` in `harwest.yaml`. If the agent sets its own `model` in
`agents/<name>.yaml`, update that value instead. It overrides the workspace default.

## Connect a model

See [the example environment file](../../.env.example) for supported variables. Set the selected provider's key in your shell or the .env file where you launch Bun. Keep credentials out of YAML. Harwest uses the official AI SDK providers internally and sends requests directly to each provider. Provider charges may apply.

| Provider | Environment variable |
| --- | --- |
| `openai` | `OPENAI_API_KEY` |
| `anthropic` | `ANTHROPIC_API_KEY` |
| `google` | `GEMINI_API_KEY` |
| `mistral` | `MISTRAL_API_KEY` |
| `deepseek` | `DEEPSEEK_API_KEY` |

To use a different environment variable name, add an optional mapping to
`harwest.yaml`. Keep the secret in your shell or local `.env`.

```yaml
defaultProvider: google
apiKeyEnv:
  google: MY_PERSONAL_GOOGLE_KEY
```

Set `MY_PERSONAL_GOOGLE_KEY` to your key. In `agents/helper.yaml`, use a single
variable name for the agent's provider.

```yaml
name: helper
instructions: Be helpful.
provider: openai
apiKeyEnv: MY_OPENAI_API_KEY
```

Omit `provider` to use the current workspace provider. The single key follows
that default if you edit the workspace. Pin the provider as above to keep
the key tied to OpenAI. A run override that switches providers skips the
single key. Agents can also use the same per-provider mapping as workspaces.

For the selected provider, Harwest checks the agent setting first, then the
workspace mapping, then the provider's default variable name. If the chosen
variable is empty or missing, the run stops. Review mappings
and custom endpoints before running a workspace from someone else.

```sh
bun run cli create agent reviewer --project render --provider openai --model gpt-4o-mini --instructions "Review code for bugs."
bun run cli run reviewer "Review this expression: 10 / 0" --project render
```

Use a model ID available to your account. A run flag overrides the agent model, which overrides the workspace model. Switching providers discards models belonging to the previous provider. If no model is configured, supply `--model` when running the agent.

## Other OpenAI-compatible providers

Choose **Other OpenAI-compatible provider** during setup or agent creation.
Enter an ID such as `acme`. Set these variables in the .env where you run Bun,
using the provider's own API base URL and key.

```dotenv
ACME_BASE_URL=https://api.example.com/v1
ACME_API_KEY=your_key
```

Harwest uppercases the ID and replaces dots and hyphens with underscores.
Choose an ID whose key is not reserved by a built-in provider. For example, `gemini` is reserved because Google uses `GEMINI_API_KEY`.
Use HTTPS for remote endpoints. HTTP is allowed for loopback servers.
Harwest sends a bearer token to the configured URL and appends `/models` for
discovery and `/chat/completions` for generation. Enter the model manually
if listing is unavailable. Specify the provider alongside namespaced model IDs.

```sh
bun run cli create agent helper --project render --provider acme --model org/model
```

DeepSeek has a built-in URL. Type `deepseek` under **Other OpenAI-compatible provider** or use `--provider deepseek`
and set `DEEPSEEK_API_KEY`.

## Files and commands

- `init` prompts for a folder. Enter accepts `Harwest`, or use `./` for the current directory. Setup preserves existing files.
- New workspaces use schema version 1. Unversioned files still load. Unsupported versions are rejected. A workspace starts with `harwest.yaml` and `agents/`. Each agent lives in `agents/<name>.yaml`. Keep the name in sync with its filename. Changes take effect on the next command.
- Model IDs are literal. Replace legacy `model: openai/gpt-4o` with separate `provider: openai` and `model: gpt-4o` fields. In `harwest.yaml`, use `defaultProvider` and `defaultModel`. Keep slashes that belong to the actual model ID.
- `--project` selects a child folder. Without it the CLI checks the current directory, then the default and legacy workspace folders.
- `--json` on init, create, list or run skips prompts and artwork. Pass an agent name to create. Success goes to stdout and errors to stderr with a nonzero exit code.
- `preview` shows the pixel mascot.

## Development

`src/index.ts` starts the CLI. `src/cli.ts` routes arguments, `src/commands/` handles commands, `src/project/` handles files, and `src/ui/` renders the terminal. Agent validation and model execution live in `@harwest/core`.

Run `bun test apps/cli/tests`. The tests use temporary workspaces and a local mock API.
