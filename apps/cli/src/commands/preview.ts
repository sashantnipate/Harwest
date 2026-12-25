import { welcome } from "../ui/mascot";

export function preview(args: string[]) {
  if (args.length) throw Error("Usage: harwest preview (no image path required)");
  welcome(true);
}
