import type { Key } from "node:readline";
import { HarwestError } from "@harwest/core";
import { dim, gold } from "./logger";

export function cancelled(key: Key) {
  return (
    key.name === "escape" ||
    Boolean(key.ctrl && (key.name === "c" || key.name === "d"))
  );
}

export async function select(
  keys: AsyncIterator<unknown[]> | undefined,
  label: string,
  description: string,
  choices: {
    id?: string;
    title: string;
    custom?: boolean;
    refresh?: boolean;
  }[],
  searchable = false,
) {
  const { stdout } = process;
  if (!keys) throw new HarwestError("Interactive terminal required.");
  const hint = searchable ? "Type to filter · " : "";
  console.log(
    `  ${gold("◆")} ${label}\n  │  ${dim(description)}\n  │  ${dim(hint + "↑ ↓ to move · Enter to select")}`,
  );
  let selected = 0;
  let query = "";
  let matches = choices;
  let height = 0;
  const draw = () => {
    const width = Math.max(1, (stdout.columns || 80) - 10);
    const limit = Math.max(1, Math.min(7, (stdout.rows || 24) - 6));
    const start = Math.max(0, selected - limit + 1);
    const visible = matches.slice(start, start + limit);
    const rows = visible.map(({ title }, i) => {
      const text = title.slice(0, width);
      return (
        "  │  " +
        (start + i === selected ? gold("● " + text) : dim("○ " + text))
      );
    });
    if (searchable) {
      const status = `${selected + 1}/${matches.length}  Filter: ${query}`;
      rows.unshift("  │  " + dim(status.slice(0, width)));
    }
    height = rows.length;
    stdout.write(rows.join("\n") + "\n");
  };
  stdout.write("\x1b[?25l");
  try {
    draw();
    for (;;) {
      const { value, done } = await keys.next();
      if (done) throw new HarwestError("Setup cancelled.");
      const [char, key] = value as [string | undefined, Key];
      if (cancelled(key)) {
        throw new HarwestError("Setup cancelled.");
      }
      const confirm = key.name === "return" || key.name === "enter";
      if (key.name === "up") {
        selected = (selected + matches.length - 1) % matches.length;
      } else if (key.name === "down") {
        selected = (selected + 1) % matches.length;
      } else if (searchable && !confirm) {
        if (key.name === "backspace") query = query.slice(0, -1);
        else if (char && /^[\w.:/-]+$/.test(char)) query += char.toLowerCase();
        else continue;

        matches = choices.filter(
          (choice) =>
            !query || choice.custom || choice.id?.toLowerCase().includes(query),
        );
        selected = 0;
      } else if (char && /^\d$/.test(char) && Number(char) < matches.length) {
        selected = Number(char);
      } else if (!confirm) continue;
      stdout.write(`\x1b[${height}A\r\x1b[J`);
      if (confirm) {
        const choice = matches[selected]!;
        console.log(`  │  ${gold("✓")} ${choice.title}\n  │`);
        return choice;
      }
      draw();
    }
  } finally {
    stdout.write("\x1b[?25h");
  }
}
