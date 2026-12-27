import { test, expect, spyOn } from "bun:test";
import { modelPrompt } from "../src/ui/model-prompt";

async function* keys(...names: string[]) {
  for (const name of names)
    yield [name.length === 1 ? name : undefined, { name }];
}

test("filtering a catalog selects the matching ID", async () => {
  const output = spyOn(process.stdout, "write").mockImplementation(() => true);
  const log = spyOn(console, "log").mockImplementation(() => {});
  try {
    const choose = modelPrompt(
      keys("b", "return"),
      async () => "",
      async () => ({ ids: ["alpha", "beta"], source: "fixture" }),
    );
    expect(await choose("sample")).toBe("beta");
  } finally {
    output.mockRestore();
    log.mockRestore();
  }
});

test("escape during lookup cancels even when the catalog returns cached data", async () => {
  const before = process.stdin.listenerCount("keypress");
  const output = spyOn(process.stdout, "write").mockImplementation(() => true);
  try {
    const choose = modelPrompt(
      keys("return"),
      async () => "",
      async () => {
        process.stdin.emit("keypress", "", { name: "escape" });
        return { ids: ["cached"], source: "fixture" };
      },
    );
    await expect(choose("sample")).rejects.toThrow("Setup cancelled.");
    expect(process.stdin.listenerCount("keypress")).toBe(before);
  } finally {
    output.mockRestore();
  }
});
