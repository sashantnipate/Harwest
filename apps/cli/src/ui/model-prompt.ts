import { HarwestError, pickerModels, type Provider } from "@harwest/core";
import type { Key } from "node:readline";
import { select, cancelled } from "./menu";

export function modelPrompt(
  keys: AsyncIterator<unknown[]> | undefined,
  ask: (label: string, hint: string) => Promise<string>,
  load = pickerModels,
) {
  const { stdin, stdout } = process;
  return async function model(
    provider: Provider,
    inherited?: string,
    label = "Model",
  ) {
    let refresh = false;
    for (;;) {
      const controller = new AbortController();
      const cancel = (_: string, key: Key) => {
        if (cancelled(key)) {
          controller.abort(new HarwestError("Setup cancelled."));
        }
      };
      stdout.write("  │  Loading model catalog…");
      stdin.on("keypress", cancel);
      const { ids, issue } = await load(provider, fetch, {
        refresh,
        signal: controller.signal,
      }).finally(() => {
        stdin.off("keypress", cancel);
        stdout.write("\r\x1b[2K");
      });

      controller.signal.throwIfAborted();

      const title = inherited
        ? `Workspace default (${inherited})`
        : "Configure later";
      const choices = [
        { title },
        { title: "Refresh models", refresh: true },
        ...ids.map((id) => ({ id, title: id })),
        { title: "Enter custom model ID", custom: true },
      ];
      const count = ids.length;
      const summary = `${count} ${count === 1 ? "model" : "models"}`;
      const description = issue ? `${summary}\n  │  ${issue}` : summary;
      const choice = await select(keys, label, description, choices, true);
      if (choice.refresh) {
        refresh = true;
        continue;
      }
      if (!choice.custom) return choice.id;

      const id = await ask("Model ID", "[as listed by the provider]");
      return id || undefined;
    }
  };
}
