import type { AgentStep } from "@harwest/core";
import { dim, gold, mint, red } from "./logger";
import { supportsColor } from "./mascot";

function duration(ms: number) {
  if (ms < 1) return "<1 ms";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

export function runProgress(agent: string) {
  // Keep redirected stdout usable as the plain answer.
  const output = process.stdout.isTTY ? process.stdout : process.stderr;
  const live = supportsColor() && !process.env.NO_MOTION;
  const frames = ["·", "✧", "✦", "✧"];
  let timer: ReturnType<typeof setInterval> | undefined;

  output.write(`\n  ${gold("◆ " + agent)}\n  ${dim("│")}\n`);

  function onStep(step: AgentStep) {
    if (step.status === "running") {
      if (!live || output.columns < 40) return;
      // Fast steps finish before the first frame, avoiding a flash.
      let frame = 0;
      timer = setInterval(() => {
        const icon = gold(frames[frame++ % frames.length]!);
        const elapsed = dim(duration(Date.now() - step.startedAt));
        output.write(`\r\x1b[2K  ${dim("├─")} ${icon} ${step.name.padEnd(21)}${elapsed}`);
      }, 120);
      timer.unref();
      return;
    }

    if (timer) {
      clearInterval(timer);
      timer = undefined;
      output.write("\r\x1b[2K");
    }
    const failed = step.status === "failed" || step.status === "cancelled";
    const branch = dim(failed ? "└─" : "├─");
    const icon = failed ? red("✗") : mint("✓");
    const time = duration(step.durationMs ?? 0);
    const label = output.columns < 40 ? step.name : step.name.padEnd(19);
    output.write(`  ${branch} ${icon} ${label}  ${dim(time)}\n`);
  }

  function finish(model: string) {
    output.write(`  ${dim("└─")} ${gold("Reply")}  ${dim(model)}\n\n`);
  }

  return { onStep, finish };
}
