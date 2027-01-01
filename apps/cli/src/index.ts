#!/usr/bin/env node
import { runCli } from "./cli";
import { handleError } from "./errors/handler";

try {
  await runCli(process.argv.slice(2));
} catch (error) {
  handleError(error);
}
