import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pickerModels } from "../src";

test("a corrupt catalog is replaced by the next successful lookup", async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), "harwest-cache-"));
  let calls = 0;
  const request = async () =>
    Response.json({
      data: [{ type: "language", id: "sample/model-" + ++calls }],
    });
  try {
    const load = () => pickerModels("sample", request, { cacheDir });
    expect((await load()).ids).toEqual(["model-1"]);
    const [file] = await readdir(cacheDir);
    await writeFile(join(cacheDir, file!), "{");
    expect((await load()).ids).toEqual(["model-2"]);
    expect((await load()).ids).toEqual(["model-2"]);
    expect(calls).toBe(2);
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
});
