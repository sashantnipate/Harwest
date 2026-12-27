/** Messages are safe to show in both terminal and JSON output. */
export class HarwestError extends Error {
  override name = "HarwestError";
}
