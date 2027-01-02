import { expect, test } from "bun:test";
import { setImmediate as tick } from "node:timers/promises";
import { createHarwest, type RunEvent } from "../src";

const agent = { name: "writer", instructions: "Test" };

test("invalid JavaScript options fail before execution", async () => {
  for (const options of [
    { adapter: true }, { override: "wrong" }, { override: [] }, { signal: {} },
    { timeoutMs: null }, { adapterTimeoutMs: 0 }, { onAdapterError: "wrong" },
  ]) {
    // @ts-expect-error Exercise the public JavaScript boundary.
    await expect(createHarwest().run(agent, "hi", options))
      .rejects.toMatchObject({ code: "INVALID_INPUT" });
  }
});

test("changing run options cannot disconnect the original abort signal", async () => {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const run = createHarwest().run(agent, "hi", options);
  options.signal = new AbortController().signal;
  controller.abort();
  await expect(run).rejects.toMatchObject({ code: "CANCELLED" });
});

test("a stalled write is observable and later events are still attempted", async () => {
  const events: RunEvent[] = [];
  const problems: string[] = [];
  const client = createHarwest({
    adapterTimeoutMs: 10,
    onAdapterError(reason) { problems.push(reason); },
    adapter(event) {
      events.push(event);
      if (event.type === "started") return new Promise<void>(() => {});
      if (event.type === "failed") throw Error("unavailable");
    },
  });
  await expect(client.run(agent, "hi")).rejects.toMatchObject({ code: "MISSING_PROVIDER" });
  expect(problems).toEqual(["timeout", "rejected"]);
  expect(events.map(event => event.sequence)).toEqual([1, 2, 3, 4]);
  expect(events.at(-1)?.type).toBe("failed");
}, 500);

test("shared adapters can separate simultaneous runs of the same agent", async () => {
  const runs = new Map<string, string[]>();
  const client = createHarwest({
    adapter(event) {
      const history = runs.get(event.runId) ?? [];
      history.push(event.type);
      runs.set(event.runId, history);
    },
  });
  const results = await Promise.allSettled(
    Array.from({ length: 100 }, () => client.run(agent, "hi")),
  );
  expect(results.every(result => result.status === "rejected")).toBe(true);
  expect(runs.size).toBe(100);
  for (const history of runs.values()) {
    expect(history).toEqual(["started", "step", "step", "failed"]);
  }
});

test("cancelling a stalled progress write releases the run immediately", async () => {
  const controller = new AbortController();
  const events: string[] = [];
  const client = createHarwest({
    adapter(event) {
      events.push(event.type);
      queueMicrotask(() => controller.abort());
      return new Promise<void>(() => {});
    },
  });
  await expect(client.run(agent, "hi", { signal: controller.signal }))
    .rejects.toMatchObject({ code: "CANCELLED" });
  expect(events).toEqual(["started", "cancelled"]);
}, 500);

test("a cancelled run returns before its terminal write times out and releases it", async () => {
  const timeout = Promise.withResolvers<string>();
  let released = false;
  const client = createHarwest({
    adapterTimeoutMs: 25,
    adapter(event, signal) {
      if (event.type !== "cancelled") return;
      return new Promise<void>(resolve => {
        signal.addEventListener("abort", () => {
          released = true;
          resolve();
        }, { once: true });
      });
    },
    onAdapterError(reason, event) {
      if (event.type === "cancelled") timeout.resolve(reason);
    },
  });
  await expect(client.run(agent, "hi", { signal: AbortSignal.abort() }))
    .rejects.toMatchObject({ code: "CANCELLED" });
  expect(released).toBe(false);
  expect(await timeout.promise).toBe("timeout");
  expect(released).toBe(true);
}, 1000);

test("malformed JavaScript inputs produce safe errors and failure events", async () => {
  const events: RunEvent[] = [];
  const client = createHarwest({ adapter(event) { events.push(event); } });
  // @ts-expect-error JavaScript callers can pass a null agent.
  await expect(client.run(null, "hi")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(events.map(event => event.type)).toEqual(["failed"]);
  // @ts-expect-error JavaScript callers can pass a null prompt.
  await expect(client.run(agent, null)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(events.filter(event => event.type === "failed")).toHaveLength(2);
});

test("awaits each adapter write and preserves the original error", async () => {
  const events: RunEvent[] = [];
  const client = createHarwest({
    async adapter(event) {
      if (event.type === "started" || event.type === "failed") await tick();
      events.push(event);
    },
  });
  await expect(client.run(agent, "private prompt")).rejects.toThrow("agent.provider");
  expect(events.map(event => event.type === "step" ? event.step.status : event.type))
    .toEqual(["started", "running", "failed", "failed"]);
  expect(events.at(-1)).toMatchObject({ agent: "writer", type: "failed", code: "MISSING_PROVIDER" });
  expect(JSON.stringify(events)).not.toContain("private prompt");
});

test("each host invocation can supply its own adapter", async () => {
  const defaults: RunEvent[] = [];
  const local: RunEvent[] = [];
  const client = createHarwest({ adapter(event) { defaults.push(event); } });
  await expect(client.run(agent, "hi", {
    signal: AbortSignal.abort(),
    adapter(event) { local.push(event); },
  })).rejects.toThrow("cancelled");
  expect(local.at(-1)).toMatchObject({ type: "cancelled", code: "CANCELLED" });
  expect(defaults).toHaveLength(0);
  await expect(client.run("../invalid", "hi")).rejects.toThrow("valid agent name");
  expect(defaults.map(event => event.type)).toEqual(["started", "failed"]);
  expect(JSON.stringify(defaults)).not.toContain("../invalid");
});
