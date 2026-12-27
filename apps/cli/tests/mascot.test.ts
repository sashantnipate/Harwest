import { expect, test } from "bun:test";
import { agentSprite, harwestSprite } from "../src/ui/sprite";

test("the agent runs in four poses without shifting the header", () => {
  const frames = [0, 1, 2, 3].map((i) => agentSprite(true, i));
  expect(new Set(frames).size).toBe(4);
  expect(agentSprite(true, 4)).toBe(agentSprite(true, 0));
  expect(agentSprite(false)).not.toContain("\x1b");
  for (const sprite of frames) {
    const lines = sprite.split("\n");
    expect(lines).toHaveLength(8);
    expect(Math.max(...lines.map((line) => Bun.stringWidth(line)))).toBe(22);
  }
});

test("full sprite centers HARWEST below the artwork without white backing", () => {
  const sprite = harwestSprite();
  const lines = Bun.stripANSI(sprite).split("\n");
  expect(lines.length).toBe(18);
  const artwork = lines.slice(0, 14);
  const title = lines.slice(14);
  expect(Math.max(...artwork.map((line) => Bun.stringWidth(line)))).toBe(36);
  expect(Math.max(...title.map((line) => Bun.stringWidth(line)))).toBe(36);
  expect(title.every((line) => /^[▀▄ ]+$/.test(line))).toBe(true);
  expect(sprite).not.toContain("48;2;255;255;255");
  expect(sprite.split("\n").every((line) => line.endsWith("\x1b[0m"))).toBe(
    true,
  );
});

test("terminals narrower than the artwork show just the title", () => {
  expect(harwestSprite(36)).toBe(harwestSprite());
  expect(Bun.stripANSI(harwestSprite(35))).toBe("HARWEST");
});
