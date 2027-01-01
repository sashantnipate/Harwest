#!/usr/bin/env node
import { existsSync } from "node:fs";
import { runCli } from "./cli";
import { handleError } from "./errors/handler";

try {
  // Bun already loads .env from the current working directory.
  if (!process.versions.bun && existsSync(".env")) process.loadEnvFile();

  await runCli(process.argv.slice(2));
} catch (error) {
  handleError(error);
}
