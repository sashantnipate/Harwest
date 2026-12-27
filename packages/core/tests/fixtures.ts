// Scope test credentials to one case, even if an assertion fails.
export function setTestEnv(values: Record<string, string>) {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(values)) {
    previous.set(key, process.env[key]);
    process.env[key] = value;
  }

  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

export function useTestProvider() {
  return setTestEnv({
    SAMPLE_BASE_URL: "https://sample.example/v1",
    SAMPLE_API_KEY: "test-key",
  });
}
