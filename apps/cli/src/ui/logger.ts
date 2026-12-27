import { supportsColor } from "./mascot";

function paint(code: string, text: string) {
  return supportsColor() ? `\x1b[${code}m${text}\x1b[0m` : text;
}
export const gold = (text: string) => paint("1;38;2;255;196;36", text);
export const dim = (text: string) => paint("2", text);
// A checkout can run the CLI before the harwest executable is installed.
export const invocation =
  process.env.npm_lifecycle_event === "cli" ? "bun run cli" : "harwest";
export const logger = {
  info: (message: string) => console.log(message),
  error: (message: string) =>
    console.error(
      process.stderr.isTTY && supportsColor()
        ? `  ${paint("31", "×")} ${message}`
        : message,
    ),
  success: (message: string) =>
    console.log(
      supportsColor()
        ? `  ${paint("1;38;2;99;226;172", "✓")} ${message}`
        : message,
    ),
  next: (command: string) =>
    console.log(
      `  ${dim("Next")}  ${gold(command.replace(/^harwest\b/, invocation))}\n`,
    ),
};
