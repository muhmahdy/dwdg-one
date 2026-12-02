/* Vercel entry: the same app as src/main.ts, served as a Vercel Function (one deployment, every /api/... path). The hub settings
   come from the project's environment variables; nothing is read from a file. The rate limiter counts in this instance's memory
   (see README, "Limits"): give createApp() a shared limiter before relying on it across instances. */
import { handle } from "hono/vercel";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { createHubGateway } from "../src/lib/hub/gateway.ts";
import { createSpokeGateway } from "../src/lib/spoke/gateway.ts";

const config = loadConfig();
const app = createApp({
  config,
  hub: createHubGateway(config),
  spokes: createSpokeGateway(),
});
const handler = handle(app);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
