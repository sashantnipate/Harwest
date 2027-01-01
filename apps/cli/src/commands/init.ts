import { selection } from "@harwest/core";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Options } from "../options";
import { gold as heading, logger, projectFlag } from "../ui/logger";
import { interactive, prompts } from "../ui/prompts";
import { initializeProject } from "../project/initialize";
import { defaultProject, projectName } from "../project/paths";
import { supportsColor, welcome } from "../ui/mascot";

const gold = "\x1b[1;38;2;255;196;36m";
const mint = "\x1b[1;38;2;99;226;172m";
const dim = "\x1b[2m";
const reset = "\x1b[0m";

async function showResult(config: string, created: boolean) {
  const message = created ? `Created ${config}` : `Keeping existing ${config}`;
  if (!supportsColor()) {
    console.log(message);
    console.log("Project ready.");
    return;
  }
  const { stdout } = process;
  if (created && stdout.columns >= 32) {
    for (const frame of ["·", "✧", "✦", "✧", "·", "✓"]) {
      stdout.write(`\r\x1b[2K  ${gold}${frame}${reset} Project ready`);
      await sleep(75);
    }
    stdout.write("\r\x1b[2K");
  }
  console.log(`  ${mint}✓ Project ready${reset}`);
  console.log(`  ${dim}├─${reset} ${message}`);
  console.log(`  ${dim}└─${reset} agents/\n`);
}

export async function init(name: string | undefined, { json, provider, model }: Options) {
  if (name !== undefined) projectName(name);
  if (!json) {
    welcome(true);
    if (interactive())
      console.log(
        `\n  ${heading("┌  Creating project")}${name ? "  " + name : ""}\n  │`,
      );
  }
  ({ provider, model } = selection(provider, model));
  if (
    !json &&
    (!name ||
      (interactive() && (provider === undefined || model === undefined)))
  ) {
    const ui = prompts();
    try {
      if (!name)
        name = projectName(
          (await ui.ask(
            "Project name (./ for current directory)",
            "[" + defaultProject + "]",
          )) || defaultProject,
        );
      if (interactive() && !existsSync(join(name, "harwest.yaml"))) {
        provider ??= await ui.provider("Default provider");
        if (provider && !model) {
          model = await ui.model(provider, undefined, "Default model");
        }
      }
    } finally {
      ui.close();
    }
  }
  const { config, created } = await initializeProject(name, provider, model);
  if (json) return console.log(JSON.stringify({ config, created }));
  await showResult(config, created);
  const dir = dirname(config);
  logger.next("harwest create agent" + (dir === "." ? "" : projectFlag(dir)));
}
