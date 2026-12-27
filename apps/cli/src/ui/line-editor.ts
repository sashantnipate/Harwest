import type { Key } from "node:readline";

export function editLine(
  text: string[],
  cursor: number,
  char: string | undefined,
  key: Key,
) {
  if (key.name === "backspace") {
    if (cursor) text.splice(--cursor, 1);
  } else if (key.name === "delete") text.splice(cursor, 1);
  else if (key.name === "left") cursor = Math.max(0, cursor - 1);
  else if (key.name === "right") cursor = Math.min(text.length, cursor + 1);
  else if (key.name === "home") cursor = 0;
  else if (key.name === "end") cursor = text.length;
  else if (char && !key.ctrl && !key.meta && !/[\x00-\x1f\x7f]/.test(char)) {
    text.splice(cursor++, 0, char);
  }
  return cursor;
}
