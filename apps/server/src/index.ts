import { serviceName } from "@harwest/core";
import { dashboardMessage } from "@harwest/dashboard";

export function startServer(port = 4000) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port,
    routes: {
      "/health": () => Response.json({ service: serviceName, status: "ok" }),
      "/dashboard": () => new Response(dashboardMessage),
    },
    fetch: () => new Response("Not found", { status: 404 }),
  });
}
