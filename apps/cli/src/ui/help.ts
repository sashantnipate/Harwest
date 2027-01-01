import stringWidth from "string-width";
import { version } from "../../package.json";
import { optionLabels } from "../options";
import { dim, gold, invocation } from "./logger";
import { supportsColor } from "./mascot";
import { harwestSprite } from "./sprite";

export function printHelp(commands: { title: string; description: string }[]) {
  const row = (label: string, description: string) =>
    "  " + label.padEnd(24) + description;
  const color = supportsColor();
  const heading = color
    ? gold("HARWEST") + "   " + dim("v" + version)
    : "Usage: harwest <command>  v" + version;
  const lines = [
    heading,
    "",
    gold("Commands"),
    ...commands.map(({ title, description }) => row(title, description)),
    "",
    gold("Options"),
    ...optionLabels().map(({ label, description }) => row(label, description)),
    "",
    dim("Try  ") + gold(invocation + " init render"),
  ];
  const columns = process.stdout.columns;
  if (color && columns >= 90) {
    const mascotRows = harwestSprite().split("\n");
    const length = Math.max(lines.length, mascotRows.length);
    const sideBySide = Array.from({ length }, (_, index) => {
      const line = lines[index] ?? "";
      const mascotRow = mascotRows[index] ?? "";
      // Color codes take up bytes but occupy no columns on screen.
      const visibleWidth = stringWidth(mascotRow);
      const padding = " ".repeat(40 - visibleWidth);
      return `  ${mascotRow}${padding}${line}`;
    });
    console.log(sideBySide.join("\n"));
    return;
  }

  if (color && process.stdout.rows >= 38) {
    console.log(harwestSprite(columns));
  }
  // Reduce the space between help columns on narrow terminals.
  const displayLines =
    columns < 48
      ? lines.map((line) => line.replace(/ {2,}(?=\S)/g, "  "))
      : lines;
  console.log(displayLines.join("\n"));
}
