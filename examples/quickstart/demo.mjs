import { createHarwest, HarwestError } from "harwest";
import { setTimeout as wait } from "node:timers/promises";

const mode = process.argv[2] ?? "success";
if (!["success", "short", "busy", "slow"].includes(mode)) {
  console.error("Choose success, short, busy or slow.");
  process.exit(1);
}

// Simulate a provider locally. No request leaves this process.
process.env.DEMO_BASE_URL = "https://demo.example/v1";
process.env.DEMO_API_KEY = "demo-only";
globalThis.fetch = async () => {
  await wait(300);
  if (mode === "busy") {
    return Response.json({ error: { message: "Rate limited" } }, { status: 429 });
  }
  const content = mode === "short" ? "The release" : "The release is ready for review.";
  return Response.json({
    id: "demo", object: "chat.completion", model: "local", created: 1,
    choices: [{
      index: 0, message: { role: "assistant", content },
      finish_reason: mode === "short" ? "length" : "stop",
    }],
  });
};

const harwest = createHarwest({
  adapterTimeoutMs: 100,
  async adapter(event, signal) {
    if (mode === "slow" && event.type === "started") await wait(200);
    if (signal.aborted) return;
    const label = event.type === "step" ? `${event.step.name} · ${event.step.status}` : event.type;
    console.log(event.sequence, label);
  },
  onAdapterError(reason, event) {
    console.warn(`Progress update ${event.sequence} skipped (${reason})`);
  },
});

const agent = {
  name: "writer", instructions: "Summarize the release.",
  provider: "demo", model: "local",
};

try {
  const result = await harwest.run(agent, "What is the release status?");
  console.log(result.text);
  console.log("Finish reason", result.finishReason);
  console.log("Run ID", result.runId);
  console.log("Total time", result.totalDurationMs, "ms");
} catch (error) {
  if (!(error instanceof HarwestError)) throw error;
  console.error(error.message);
  console.error("HTTP", error.status, "· retryable", error.retryable);
  process.exitCode = 1;
}
