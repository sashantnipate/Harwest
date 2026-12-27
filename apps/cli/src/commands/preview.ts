import { HarwestError } from "@harwest/core";
import { welcome } from "../ui/mascot";

export function preview(args: string[]) {
  if (args.length)
    throw new HarwestError("Usage: harwest preview (no image path required)");
  welcome(true);
}
