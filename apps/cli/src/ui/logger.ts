import { supportsColor } from "./mascot";

function paint(code: string, text: string) {
  return supportsColor() ? `\x1b[${code}m${text}\x1b[0m` : text;
}
export const gold = (text: string) => paint("1;38;2;255;196;36", text);
export const mint = (text: string) => paint("1;38;2;99;226;172", text);
export const red = (text: string) => paint("31", text);
export const dim = (text: string) => paint("2", text);
// A checkout can run the CLI before the harwest executable is installed.
export const invocation =
  process.env.npm_lifecycle_event === "cli" ? "bun run cli" : "harwest";

// Single quotes keep dollar signs and command substitutions literal.
// PowerShell doubles quotes while POSIX shells split the quoted string.
export function projectFlag(project?: string) {
  if (!project) return "";
  const literal =
    process.platform === "win32" && !process.env.MSYSTEM
      ? project.replace(/['\u2018-\u201b]/g, "$&$&")
      : project.replaceAll("'", `'"'"'`);
  return ` --project '${literal}'`;
}

export const logger = {
  info: (message: string) => console.log(message),
  error: (message: string) =>
    console.error(
      process.stderr.isTTY && supportsColor()
        ? `  ${red("×")} ${message}`
        : message,
    ),
  success: (message: string) =>
    console.log(
      supportsColor()
        ? `  ${mint("✓")} ${message}`
        : message,
    ),
  next: (command: string) =>
    console.log(
      `  ${dim("Next")}  ${gold(command.replace(/^harwest\b/, invocation))}\n`,
    ),
};
