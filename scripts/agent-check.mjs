import assert from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { setImmediate as tick } from "node:timers/promises";
import * as harwest from "harwest";

assert.deepEqual(Object.keys(harwest).sort(), ["HarwestError", "createHarwest"]);
const client = harwest.createHarwest();
assert.deepEqual(Object.keys(client), ["run"]);

process.env.SAMPLE_BASE_URL = "https://sample.example/v1";
process.env.SAMPLE_API_KEY = "fake-key";
const response = Promise.withResolvers();
globalThis.fetch = () => response.promise;
const agent = { name: "writer", instructions: "Test" };
const configured = { ...agent, provider: "sample", model: "test" };

function reply(content = "OK", finish_reason = "stop") {
  return Response.json({
    id: "test", object: "chat.completion", model: "test", created: 1,
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason }],
  });
}

const files = readdirSync(".");
const pending = [];
const active = client.run(configured, "private prompt", {
  adapter(event) { pending.push(event); },
});
await tick();
assert.equal(pending.at(-1).step.status, "running");
assert.equal(pending.at(-1).step.id, "generate");
assert.doesNotMatch(JSON.stringify(pending), /private prompt|fake-key/);

response.resolve(reply());
const done = await active;
assert.equal(done.text, "OK");
assert.equal(done.finishReason, "stop");
assert.equal(done.runId, pending[0].runId);
assert.equal(pending.at(-1).type, "completed");
assert.doesNotMatch(JSON.stringify(pending), /private prompt|fake-key|OK/);
assert.equal(new Set(pending.map(event => event.runId)).size, 1);
assert.deepEqual(readdirSync("."), files);

// Observer failures must not trigger another model request.
let calls = 0;
globalThis.fetch = async () => {
  calls++;
  return reply();
};
const events = [];
const result = await client.run(configured, "hi", {
  adapter(event) {
    events.push(event.type === "step" ? event.step.id : event.type);
    if (event.type === "step") throw Error("observer failed");
    return Promise.reject(Error("async observer failed"));
  },
});
assert.equal(calls, 1);
assert.equal(result.text, "OK");
assert.deepEqual(events, [
  "started", "prepare", "prepare", "configure", "configure", "generate", "generate", "completed",
]);

mkdirSync("demo/agents", { recursive: true });
writeFileSync("demo/harwest.yaml", "version: 1\ndefaultProvider: sample\ndefaultModel: demo\n");
writeFileSync("demo/agents/writer.yaml", "name: writer\ninstructions: Test\n");
const workspace = harwest.createHarwest({ workspace: "demo" });
assert.equal((await workspace.run("writer", "hi")).model, "demo");
await assert.rejects(workspace.run("../writer", "hi"), /valid agent name/);

// A stalled completion callback must not lose a successful paid result.
const before = calls;
const stalled = await client.run(configured, "hi", {
  adapter(event) {
    if (event.type === "completed") return new Promise(() => {});
  },
});
assert.equal(stalled.text, "OK");
assert.equal(calls, before + 1);

// Release the first write after completion to reproduce late delivery.
const release = Promise.withResolvers();
const writes = [];
const late = await client.run(configured, "hi", {
  adapterTimeoutMs: 10,
  async adapter(event, signal) {
    if (event.type === "started") await release.promise;
    if (!signal.aborted) writes.push(event.sequence);
  },
});
release.resolve();
await tick();
assert.equal(late.text, "OK");
assert.deepEqual(writes, [2, 3, 4, 5, 6, 7, 8]);

globalThis.fetch = async () => reply("partial", "length");
const mutable = { ...configured };
const request = client.run(mutable, "hi");
mutable.model = "changed";
const partial = await request;
assert.equal(partial.model, "test");
assert.equal(partial.finishReason, "length");
assert.equal(partial.text, "partial");

// Keep the same agent name in two different workspaces.
mkdirSync("second/agents", { recursive: true });
writeFileSync("second/harwest.yaml", "defaultProvider: sample\ndefaultModel: second\n");
writeFileSync("second/agents/writer.yaml", "name: writer\ninstructions: Second\n");
const second = harwest.createHarwest({ workspace: "second" });
const shared = [];
const observe = { adapter(event) { shared.push(event); } };
globalThis.fetch = async (_, options) => reply(JSON.parse(options.body).model);
const answers = await Promise.all([
  workspace.run("writer", "hi", observe),
  second.run("writer", "hi", observe),
]);
assert.deepEqual(answers.map(answer => answer.text), ["demo", "second"]);
const ids = new Set(shared.map(event => event.runId));
assert.equal(ids.size, 2);
for (const id of ids) {
  const history = shared.filter(event => event.runId === id);
  assert.equal(history[0].type, "started");
  assert.equal(history.at(-1).type, "completed");
  assert.equal(history.length, 8);
}

const failures = [];
const track = { adapter(event) { failures.push(event); } };
for (const status of [401, 410, 429, 503]) {
  globalThis.fetch = async () => Response.json({ error: { message: "private error" } }, { status });
  await assert.rejects(client.run(configured, "hi", track), error =>
    error.code === "REQUEST_FAILED" && error.status === status &&
    error.retryable === (status === 429 || status === 503) && error.provider === "sample" &&
    (status !== 410 || (
      error.message.includes("current models") &&
      error.message.includes("agent or workspace model") &&
      error.message.includes("run override") &&
      error.message.includes("API base URL") &&
      !/Refresh models|API_KEY/.test(error.message)
    )) &&
    error.step === "generate" && error.runId === failures.at(-1).runId &&
    !error.message.includes("private error"));
}
assert.equal(failures.at(-2).step.status, "failed");
assert.equal(failures.at(-1).code, "REQUEST_FAILED");
assert.doesNotMatch(JSON.stringify(failures), /private error|fake-key|stack/);

globalThis.fetch = async () => reply("  ");
await assert.rejects(client.run(configured, "hi"), { code: "EMPTY_REPLY" });

// Simulate a provider that waits until the caller or deadline aborts it.
globalThis.fetch = (_, { signal }) => new Promise((_, reject) => {
  if (signal.aborted) return reject(signal.reason);
  signal.addEventListener("abort", () => reject(signal.reason), { once: true });
});
const keepAlive = setTimeout(() => { throw Error("Timeout was ignored"); }, 5000);
try {
  await assert.rejects(client.run(configured, "hi", { ...track, timeoutMs: 25 }), { code: "TIMEOUT" });
  assert.equal(failures.at(-2).step.status, "failed");
  assert.equal(failures.at(-1).code, "TIMEOUT");
  const controller = new AbortController();
  const request = client.run(configured, "hi", { ...track, signal: controller.signal });
  await tick();
  controller.abort();
  await assert.rejects(request, { code: "CANCELLED" });
  assert.equal(failures.at(-2).step.status, "cancelled");
  assert.equal(failures.at(-1).type, "cancelled");
} finally {
  clearTimeout(keepAlive);
}
