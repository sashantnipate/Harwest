import { expect, test } from "bun:test";
import { harwestSprite } from "../src/ui/sprite";

test("full sprite centers HARWEST below the artwork without white backing", () => {
  const sprite = harwestSprite();
  const lines = Bun.stripANSI(sprite).split("\n");
  expect(lines.length).toBe(18);
  const artwork = lines.slice(0, 14);
  const title = lines.slice(14);
  expect(Math.max(...artwork.map(line => Bun.stringWidth(line)))).toBe(36);
  expect(Math.max(...title.map(line => Bun.stringWidth(line)))).toBe(36);
  expect(title[0]).toBe("▄  ▄  ▄▄  ▄▄▄  ▄   ▄ ▄▄▄▄  ▄▄▄ ▄▄▄▄▄");
  expect(title.every(line => /^[▀▄ ]+$/.test(line))).toBe(true);
  expect(sprite).not.toContain("48;2;255;255;255");
  expect(sprite.split("\n").every(line => line.endsWith("\x1b[0m"))).toBe(true);
});

test("terminals narrower than the artwork show just the title", () => {
  expect(harwestSprite(36)).toBe(harwestSprite());
  expect(Bun.stripANSI(harwestSprite(35))).toBe("HARWEST");
});

