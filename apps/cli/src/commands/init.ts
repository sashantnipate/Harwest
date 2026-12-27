import { HarwestError, selection } from "@harwest/core";
import { dirname, join } from "node:path";
import { gold as heading, logger } from "../ui/logger";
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
      await Bun.sleep(75);
    }
    stdout.write("\r\x1b[2K");
  }
  console.log(`  ${mint}✓ Project ready${reset}`);
  console.log(`  ${dim}├─${reset} ${message}`);
  console.log(`  ${dim}└─${reset} agents/\n`);
}

export async function init(
  args: string[],
  json = false,
  provider?: string,
  model?: string,
) {
  if (args.length > 1) throw new HarwestError("Usage: harwest init [name]");
  if (args.length) projectName(args[0]);
  if (!json) {
    welcome(true);
    if (interactive())
      console.log(
        `\n  ${heading("┌  Creating project")}${args[0] ? "  " + args[0] : ""}\n  │`,
      );
  }
  ({ provider, model } = selection(provider, model));
  let name = args[0];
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
      if (
        interactive() &&
        !(await Bun.file(join(name, "harwest.yaml")).exists())
      ) {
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
  logger.next(
    "harwest create agent" + (dir === "." ? "" : ' --project "' + dir + '"'),
  );
}
