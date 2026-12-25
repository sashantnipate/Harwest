import { harwestSprite } from "./sprite";

export function welcome(preview = false) {
  const { stdout, env } = process;
  if (!stdout.isTTY || env.CI || env.NO_COLOR || env.TERM === "dumb") {
    if (preview) console.log("HARWEST");
    return;
  }
  console.log(harwestSprite(stdout.columns));
}
