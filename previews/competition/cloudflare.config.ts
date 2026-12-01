import { bindings, defineConfig } from "cf/config";

const config = defineConfig(({ mode }) => ({
  worker: {
    name: mode === "production" ? "itouoj-competition" : "itouoj-competition-staging",
    entrypoint: "./live.mjs",
    compatibilityDate: "2026-12-01",
    workersDev: true,
    previewUrls: true,
    observability: { enabled: true, traces: { enabled: true }, redactQueryString: true },
    env: {
      API_ORIGIN: bindings.text(mode === "local" ? "http://127.0.0.1:3000" : "https://oj.itousouta.me"),
      STAGING: bindings.text(mode === "production" ? "false" : "true"),
    },
  },
}));

export default config;
