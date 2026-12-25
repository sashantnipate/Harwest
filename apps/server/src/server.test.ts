import { expect, test } from "bun:test";
import { startServer } from "./index";

test("local server exposes health and dashboard routes", async () => {
  const server = startServer(0);
  try {
    const health = await fetch(new URL("/health", server.url));
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ service: "harwest", status: "ok" });
    const page = await fetch(new URL("/dashboard", server.url));
    expect(await page.text()).toContain("Harwest dashboard");
  } finally {
    await server.stop(true);
  }
});
