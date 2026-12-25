#!/usr/bin/env bun
import { runCli } from "./cli";
import { handleError } from "./errors/handler";

try {
  await runCli(Bun.argv.slice(2));
} catch (error) {
  handleError(error);
}
