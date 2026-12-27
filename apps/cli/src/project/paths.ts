import { HarwestError } from "@harwest/core";
export const defaultProject = "Harwest";

export function projectName(name = defaultProject) {
  if (name === "." || name === "./" || name === ".\\") return ".";
  if (
    /[<>"|?*\x00-\x1f]/.test(name) ||
    /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ||
    !name.trim() ||
    name.startsWith("-") ||
    /[\\/:]/.test(name) ||
    /[. ]$/.test(name)
  ) {
    throw new HarwestError("Use a single project folder name.");
  }
  return name;
}
