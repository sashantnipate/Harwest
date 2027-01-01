import { test, expect, spyOn } from "bun:test";
import { modelPrompt } from "../src/ui/model-prompt";
import { editLine } from "../src/ui/line-editor";
import { providerChoices } from "../src/ui/prompts";

test("the first provider choice skips setup or inherits the workspace", () => {
  const choices = providerChoices();
  expect(choices.map((item) => item.title)).toEqual([
    "Skip",
    "OpenAI",
    "Anthropic",
    "Google",
    "Mistral",
    "Other OpenAI-compatible provider",
  ]);
  expect(choices.map((item) => item.id)).toEqual([
    undefined,
    "openai",
    "anthropic",
    "google",
    "mistral",
    undefined,
  ]);
  expect(providerChoices("google")[0]).toEqual({
    title: "Use workspace default (Google)",
    id: undefined,
  });
});

test("Backspace edits the character left of the cursor and stops at the start", () => {
  const text = [..."rendxer"];
  const cursor = editLine(text, 5, "\x7f", { name: "backspace" });
  expect(cursor).toBe(4);
  expect(text.join("")).toBe("render");
  expect(editLine(text, 0, "\b", { name: "backspace" })).toBe(0);
  expect(text.join("")).toBe("render");
});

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
