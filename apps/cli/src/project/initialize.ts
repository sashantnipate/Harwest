import { mkdir, writeFile } from "node:fs/promises";
import { agents, config } from "./paths";

export async function initializeProject() {
  await mkdir(agents, { recursive: true });
  try {
    await writeFile(config, "version: 1\n", { flag: "wx" });
    return { config, created: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    return { config, created: false };
  }
}
