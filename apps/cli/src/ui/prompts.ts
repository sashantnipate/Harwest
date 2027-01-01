import stringWidth from "string-width";
import { editLine } from "./line-editor";
import { select, cancelled } from "./menu";
import { modelPrompt } from "./model-prompt";
import { createInterface, emitKeypressEvents, type Key } from "node:readline";
import { on } from "node:events";
import {
  HarwestError,
  parseProvider,
  providerNames as providers,
  type Provider,
} from "@harwest/core";
import { dim, gold } from "./logger";

export function interactive() {
  return Boolean(
    process.stdin.isTTY && process.stdout.isTTY && !process.env.CI,
  );
}

export function providerChoices(fallback?: Provider) {
  const title = fallback
    ? `Use workspace default (${providers.get(fallback) ?? fallback})`
    : "Skip";

  return [
    { id: undefined, title },
    ...Array.from(providers, ([id, title]) => ({ id, title })).filter(
      (choice) => choice.id !== "deepseek",
    ),
    { id: undefined, title: "Other OpenAI-compatible provider", custom: true },
  ];
}

export function prompts() {
  const { stdin, stdout } = process;
  const terminal = interactive();
  const raw = stdin.isRaw;
  const rl = terminal
    ? undefined
    : createInterface({ input: stdin, terminal: false });
  const lines = rl?.[Symbol.asyncIterator]();
  if (terminal) {
    emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
  }
  const keys = terminal ? on(stdin, "keypress") : undefined;

  async function ask(label: string, hint = "") {
    console.log(
      terminal ? `  ${gold("◆")} ${label} ${dim(hint)}` : `${label} ${hint}`,
    );
    if (lines) {
      const line = await lines.next();
      if (line.done) throw new HarwestError("Setup cancelled.");
      return line.value.trim();
    }
    // Redraw only the visible part of a long answer.
    const prefix = `  ${dim("│")} ${gold("›")} `;
    const text: string[] = [];
    let cursor = 0;
    stdout.write(prefix);
    while (keys) {
      const { value, done } = await keys.next();
      if (done) break;
      const [char, key] = value as [string | undefined, Key];
      if (cancelled(key)) break;
      if (key.name === "return" || key.name === "enter") {
        console.log("\n" + dim("  │"));
        return text.join("").trim();
      }
      cursor = editLine(text, cursor, char, key);
      const available = Math.max(1, (stdout.columns || 80) - 7);
      let start = Math.max(0, cursor - available);
      let end = Math.min(text.length, start + available);
      while (stringWidth(text.slice(start, cursor).join("")) > available)
        start++;
      while (stringWidth(text.slice(start, end).join("")) > available)
        end--;
      const left = text.slice(start, cursor).join("");
      const right = text.slice(cursor, end).join("");
      const back = stringWidth(right);
      stdout.write(
        `\r\x1b[2K${prefix}${left}${right}` + (back ? `\x1b[${back}D` : ""),
      );
    }
    console.log();
    throw new HarwestError("Setup cancelled.");
  }

  async function provider(label: string, fallback?: Provider) {
    if (!keys) return undefined;
    const choices = providerChoices(fallback);
    const description =
      label === "Default provider"
        ? "Agents inherit this choice. You can change it later."
        : "Choose which provider this agent uses.";
    const choice = await select(keys, label, description, choices);
    if (choice.custom) {
      return parseProvider(
        await ask("Provider ID", "[e.g. groq or openrouter]"),
      );
    }
    return choice.id;
  }

  function close() {
    rl?.close();
    if (keys) {
      void keys.return?.();
      stdin.setRawMode(raw);
      stdin.pause();
    }
  }
  return { ask, provider, model: modelPrompt(keys, ask), close };
}
