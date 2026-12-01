import { createCatalogWorker } from "./worker.mjs";

const worker = createCatalogWorker(async (params, env) => {
  const endpoint = new URL("/api/public/competition-catalog", env.API_ORIGIN);
  endpoint.search = params.toString();
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Catalog API HTTP ${response.status}`);
  const data = await response.json();
  if (!data || !Array.isArray(data.topics) || !Array.isArray(data.lessons) || data.lessons.length > 24 ||
      ![data.total, data.matched, data.page, data.pages].every(Number.isSafeInteger) ||
      !data.topics.every(({ id, title }) => typeof id === "string" && typeof title === "string") ||
      !data.lessons.every(({ code, title, topic, level }) =>
        /^[a-z]\d{3}$/.test(code) && typeof title === "string" &&
        data.topics.some(({ id }) => id === topic) && ["easy", "medium", "hard"].includes(level))) {
    throw new Error("Invalid catalog API response");
  }
  return data;
});

export default worker;
