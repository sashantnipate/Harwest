import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const agents = join("harwest", "agents");

export async function init() {
  await mkdir(agents, { recursive: true });
  const config = join("harwest", "harwest.yaml");
  try {
    await writeFile(config, "version: 1\n", { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    console.log(`Keeping existing ${config}`);
  }
  console.log("Ready. Run harwest create agent assistant");
}

export async function createAgentFile(name: string, instructions: string) {
  if (!/^[a-z][a-z0-9_-]{0,63}$/.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)$/.test(name)) {
    throw Error("Use a valid agent name starting with a lowercase letter (a-z, 0-9, _ or -, max 64).");
  }
  if (!instructions.trim()) throw Error("Instructions cannot be empty.");
  const path = join(agents, name + ".yaml");
  const yaml = `name: ${JSON.stringify(name)}\ninstructions: ${JSON.stringify(instructions)}\n`;
  try {
    await writeFile(path, yaml, { flag: "wx" });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EEXIST") throw Error(`Agent already exists at ${path}`);
    if (code === "ENOENT") throw Error("Run harwest init first.");
    throw error;
  }
  console.log(`Created ${path}`);
}
