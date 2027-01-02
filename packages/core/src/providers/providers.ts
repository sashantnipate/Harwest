import { HarwestError } from "../errors";
import type { LanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createMistral } from "@ai-sdk/mistral";
import { createOpenAI } from "@ai-sdk/openai";

// Compatible APIs use Chat Completions, while native OpenAI uses Responses.
function createCompatible(options: { apiKey: string; baseURL: string }): {
  languageModel(id: string): LanguageModel;
} {
  const client = createOpenAI({
    ...options,
    fetch: Object.assign(
      (url: string | URL | Request, init?: RequestInit) =>
        fetch(url, { ...init, redirect: "error" }),
      fetch,
    ),
  });
  return { languageModel: client.chat };
}

const providers = {
  openai: {
    name: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    key: "OPENAI_API_KEY",
    create: createOpenAI,
  },
  anthropic: {
    name: "Anthropic",
    baseURL: "https://api.anthropic.com/v1",
    key: "ANTHROPIC_API_KEY",
    create: createAnthropic,
  },
  google: {
    name: "Google",
    baseURL: "https://generativelanguage.googleapis.com/v1beta",
    key: "GEMINI_API_KEY",
    create: createGoogle,
  },
  mistral: {
    name: "Mistral",
    baseURL: "https://api.mistral.ai/v1",
    key: "MISTRAL_API_KEY",
    create: createMistral,
  },
  deepseek: {
    name: "DeepSeek",
    baseURL: "https://api.deepseek.com",
    key: "DEEPSEEK_API_KEY",
    create: createCompatible,
  },
};

export const providerNames = new Map(
  Object.entries(providers).map(([id, config]) => [id, config.name]),
);

const credentialOwners = new Map<string, string>([
  ...Object.entries(providers).map(([id, { key }]) => [key, id] as const),
  // Reserve these names without adding them to Google's default lookup.
  ["GOOGLE_API_KEY", "google"],
  ["GOOGLE_GENERATIVE_AI_API_KEY", "google"],
]);

function customProvider(id: string) {
  const prefix = id.toUpperCase().replace(/[.-]/g, "_");
  const key = `${prefix}_API_KEY`;
  if (credentialOwners.has(key)) {
    throw new HarwestError(
      `${key} is reserved for a built-in provider. Choose another compatible provider ID.`,
    );
  }

  const variable = `${prefix}_BASE_URL`;
  const value = process.env[variable]?.trim();
  const url = value ? URL.parse(value) : null;
  const local =
    url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const secure =
    url && (url.protocol === "https:" || (local && url.protocol === "http:"));

  if (
    !secure ||
    !url ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new HarwestError(
      `Set ${variable} to a trusted HTTPS API base URL and ${key} in the environment.`,
    );
  }

  return {
    name: id,
    baseURL: url.href.replace(/\/+$/, ""),
    key,
    create: createCompatible,
  };
}

export function providerConfig(id: string, apiKeyEnv?: Record<string, string>) {
  const config = Object.hasOwn(providers, id)
    ? providers[id as keyof typeof providers]
    : customProvider(id);
  const variable = apiKeyEnv && Object.hasOwn(apiKeyEnv, id)
    ? apiKeyEnv[id]!
    : config.key;
  const owner = credentialOwners.get(variable.toUpperCase());
  if (owner && owner !== id)
    throw new HarwestError("API key variable reserved for another provider.");

  return { ...config, apiKey: process.env[variable]?.trim(), variable };
}
