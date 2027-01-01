import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Regular tests run the source. Compatibility checks supply the installed CLI.
export function cliCommand(preload?: string) {
  const node = process.env.HARWEST_TEST_RUNTIME === "node";
  const command = [node ? "node" : process.execPath];
  if (preload) {
    if (node) command.push("--import", pathToFileURL(preload).href);
    else command.push("--preload", preload);
  }
  command.push(process.env.HARWEST_TEST_CLI ?? join(import.meta.dir, "../src/index.ts"));
  return command;
}
