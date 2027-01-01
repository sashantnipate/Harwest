import { setTimeout as sleep } from "node:timers/promises";
import stringWidth from "string-width";
import { agentSprite, agentWidth, harwestSprite } from "./sprite";

export async function showAgentHeader(labels: string[]) {
  const { stdout } = process;
  const columns = stdout.columns ?? 80;
  const color = supportsColor();
  const beside = labels.every(
    (label) => stringWidth(label) + agentWidth + 4 < columns,
  );
  console.log();
  if (columns > agentWidth + 2) {
    const animate = color && stdout.rows >= 10 && !process.env.NO_MOTION;
    for (let frame = 0; frame <= (animate ? 8 : 0); frame++) {
      const lines = agentSprite(color, frame).split("\n");
      if (frame) {
        await sleep(85);
        if (stdout.columns !== columns || stdout.rows < lines.length + 2) break;
      }
      const header = lines.map((line, i) => {
        const label = beside && labels[i - 3];
        const gap = " ".repeat(agentWidth + 2 - stringWidth(line));
        return "  " + line + (label ? gap + label : "");
      });
      // Replace only the previous frame, before any prompt owns the cursor.
      const rewind = frame ? `\x1b[${lines.length}F\x1b[2K` : "";
      stdout.write(
        rewind + header.join(frame ? "\r\n\x1b[2K" : "\r\n") + "\r\n",
      );
    }
  }
  if (!beside) console.log("  " + labels.join("\n  "));
  console.log();
}

export function supportsColor() {
  const { stdout, env } = process;
  return stdout.isTTY && !env.CI && !env.NO_COLOR && env.TERM !== "dumb";
}

export function welcome(full = false) {
  if (!supportsColor()) {
    if (full) console.log(harwestSprite(process.stdout.columns ?? 80, false));
    return;
  }
  const sprite = harwestSprite(process.stdout.columns);
  console.log(
    full && process.stdout.columns >= 40 ? sprite.replace(/^/gm, "  ") : sprite,
  );
}
