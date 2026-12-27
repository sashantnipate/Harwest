import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { validModelId } from "../agents/models";

const day = 24 * 60 * 60 * 1000;

export function modelCache(
  provider: string,
  endpoint: string,
  key: string,
  directory: string | false = join(homedir(), ".harwest", "cache", "models"),
) {
  if (!directory) return;

  // A different account or endpoint must never reuse another account's list.
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([provider, endpoint, key]))
    .digest("hex");
  const folder = directory;
  const path = join(folder, fingerprint + ".json");

  async function read() {
    try {
      const { ids, savedAt } = JSON.parse(await readFile(path, "utf8"));
      if (!Array.isArray(ids) || !ids.length || !ids.every(validModelId))
        return;
      if (!Number.isFinite(savedAt) || savedAt > Date.now()) return;
      return { ids: ids as string[], fresh: Date.now() - savedAt < day };
    } catch {
      return undefined;
    }
  }

  async function save(ids: string[]) {
    const temp = path + "." + randomUUID();
    try {
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const data = JSON.stringify({ savedAt: Date.now(), ids });
      await writeFile(temp, data, { mode: 0o600, flag: "wx" });
      await rename(temp, path);
    } catch {
      // A read-only home directory should not prevent live discovery.
      await unlink(temp).catch(() => {});
    }
  }

  return { read, save };
}
