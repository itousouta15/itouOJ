import { prisma } from "@/lib/db";
import { loadAiKeys, PROVIDERS, type AiKeys, type Provider } from "@/lib/aiSettings";

export type ModelOption = { value: string; provider: Provider; id: string; label: string };

export const MAX_CODE_CHARS = 20_000;
const MAX_SAMPLE_CHARS = 2_000;
const MAX_STATEMENT_CHARS = 12_000;

const SYSTEM_PROMPT = `你是程式競賽的助教，負責分析一份在線上評測系統失敗的提交。請用繁體中文回答。
規則：
- 只根據提供的題目、程式碼、各測資判定與範例測資內容下結論；沒有提供的資訊（例如隱藏測資的內容、實際輸出、錯誤訊息）不要編造，直接說明無法判斷。
- 提到程式碼時用「第 N 行」標示，行號以提供的編號為準。
- 沒有參考解法，不要假裝有；若需要判斷正確做法，請由題意自行推導並說明。
- 不要在回答中貼出任何隱藏測資的內容。
- 判定縮寫：AC 通過、WA 答案錯誤、TLE 超時、RE 執行錯誤、MLE 記憶體超限、CE 編譯錯誤。
輸出格式（Markdown）：
## 總評
## 失敗測資分類（依原因分組，列出受影響的測資編號與推測原因，並標明信心程度）
## 逐行分析
## 複雜度分析
## 修正方向`;

const PROVIDER_NAMES: Record<Provider, string> = { anthropic: "Anthropic", openai: "OpenAI" };
// OpenAI 的 /models 會列出嵌入、語音、圖片等無法聊天的模型，只留聊天用的。
const OPENAI_CHAT = /^(gpt-|chatgpt-|o\d)/;
const OPENAI_EXCLUDE = /(embedding|audio|realtime|transcribe|tts|whisper|image|moderation|search|instruct|codex|dall-e|computer-use)/;

async function listAnthropic(key: string, timeoutMs: number): Promise<ModelOption[]> {
  const response = await fetch("https://api.anthropic.com/v1/models?limit=100", {
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Anthropic 模型清單讀取失敗 (${response.status})`);
  const data = (await response.json()) as { data?: { id: string; display_name?: string }[] };
  return (data.data ?? []).map((m) => ({
    value: `anthropic:${m.id}`, provider: "anthropic" as const, id: m.id,
    label: `${PROVIDER_NAMES.anthropic}・${m.display_name ?? m.id}`,
  }));
}

async function listOpenAI(key: string, timeoutMs: number): Promise<ModelOption[]> {
  const response = await fetch("https://api.openai.com/v1/models", {
    headers: { authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`OpenAI 模型清單讀取失敗 (${response.status})`);
  const data = (await response.json()) as { data?: { id: string }[] };
  return (data.data ?? []).map((m) => m.id)
    .filter((id) => OPENAI_CHAT.test(id) && !OPENAI_EXCLUDE.test(id)).sort()
    .map((id) => ({ value: `openai:${id}`, provider: "openai" as const, id, label: `${PROVIDER_NAMES.openai}・${id}` }));
}

let cache: { at: number; fingerprint: string; options: ModelOption[] } | null = null;
export function clearModelCache() { cache = null; }

// 只列出後台已設定金鑰、而且該服務實際回報「可以用」的模型；快取 5 分鐘（金鑰變動會清除）。
// timeoutMs 是每個服務的查詢上限；呼叫端有自己的逾時（例如後台頁面）時應傳入較短的值。
export async function listModels(
  keys?: AiKeys, { timeoutMs = 15_000 }: { timeoutMs?: number } = {},
): Promise<{ options: ModelOption[]; errors: string[] }> {
  const loaded = keys ?? (await loadAiKeys()).keys;
  const fingerprint = PROVIDERS.map((p) => `${p}:${loaded[p]?.slice(-6) ?? ""}`).join("|");
  if (cache && cache.fingerprint === fingerprint && Date.now() - cache.at < 300_000) return { options: cache.options, errors: [] };
  const providers: Provider[] = [];
  const jobs: Promise<ModelOption[]>[] = [];
  if (loaded.anthropic) { providers.push("anthropic"); jobs.push(listAnthropic(loaded.anthropic, timeoutMs)); }
  if (loaded.openai) { providers.push("openai"); jobs.push(listOpenAI(loaded.openai, timeoutMs)); }
  if (!jobs.length) return { options: [], errors: ["後台尚未設定 Anthropic 或 OpenAI 金鑰"] };
  const options: ModelOption[] = [];
  const errors: string[] = [];
  (await Promise.allSettled(jobs)).forEach((result, index) => {
    if (result.status === "fulfilled") options.push(...result.value);
    else if (result.reason instanceof Error && result.reason.name === "TimeoutError") {
      errors.push(`${PROVIDER_NAMES[providers[index]]} 模型清單查詢逾時，請稍後重新整理`);
    } else errors.push(result.reason instanceof Error ? result.reason.message : "模型清單讀取失敗");
  });
  if (options.length && !errors.length) cache = { at: Date.now(), fingerprint, options };
  return { options, errors };
}

async function callAnthropic(key: string, model: string, prompt: string) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 4000, system: SYSTEM_PROMPT, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Claude API 回應錯誤 (${response.status})`);
  const data = (await response.json()) as { content?: { type: string; text?: string }[] };
  return (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
}

async function callOpenAI(key: string, model: string, prompt: string) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model, max_completion_tokens: 4000,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`OpenAI API 回應錯誤 (${response.status})`);
  const data = (await response.json()) as { choices?: { message?: { content?: string | null } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}

function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max)}\n…（已截斷，原長 ${text.length} 字元）` : text;
}

export class AnalysisError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

async function buildPrompt(submissionId: number) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      problem: { select: { title: true, type: true, statement: true } },
      results: { orderBy: { order: "asc" }, include: { testCase: { select: { input: true, output: true, isSample: true } } } },
    },
  });
  if (!submission) throw new AnalysisError("找不到這筆提交", 404);
  if (submission.problem.type !== "PROGRAMMING") throw new AnalysisError("目前只支援實作題");
  if (submission.code.length > MAX_CODE_CHARS) throw new AnalysisError(`程式碼超過 ${MAX_CODE_CHARS} 字元，不分析`);
  const code = submission.code.split("\n").map((line, i) => `${String(i + 1).padStart(3, " ")} | ${line}`).join("\n");
  const verdicts = submission.results
    .map((r) => `第 ${r.order} 筆\t${r.verdict}\t${r.timeMs ?? "-"} ms\t${r.memoryKb ?? "-"} KB`).join("\n");
  // 只給範例測資的內容；隱藏測資只有判定，避免分析文字洩漏測資。
  const samples = submission.results.filter((r) => r.testCase?.isSample).map((r) =>
    `### 第 ${r.order} 筆（範例，${r.verdict}）\n輸入：\n${clip(r.testCase!.input, MAX_SAMPLE_CHARS)}\n期望輸出：\n${clip(r.testCase!.output, MAX_SAMPLE_CHARS)}\n實際輸出：\n${clip(r.actualOutput ?? "", MAX_SAMPLE_CHARS)}`).join("\n\n");
  return [
    `# 題目：${submission.problem.title}`, clip(submission.problem.statement, MAX_STATEMENT_CHARS),
    `# 提交 #${submission.id}（語言：${submission.language}，總判定：${submission.status}，分數：${submission.score ?? "-"}）`,
    "## 程式碼（含行號）", code,
    submission.compileError ? `## 編譯錯誤\n${clip(submission.compileError, MAX_SAMPLE_CHARS)}` : "",
    "## 各測資判定（編號、判定、時間、記憶體）", verdicts || "（無）",
    "## 可見的範例測資", samples || "（沒有可見的範例測資）",
  ].filter(Boolean).join("\n\n");
}

// selected 是下拉選單的值（"provider:模型 id"）；必須在目前可用清單內，避免客戶端指定任意模型。
export async function generateAnalysis(submissionId: number, selected: string): Promise<{ content: string; model: string }> {
  const { keys } = await loadAiKeys();
  const { options } = await listModels(keys);
  const option = options.find((o) => o.value === selected);
  if (!option) throw new AnalysisError("所選模型目前不可用，請重新整理頁面後再選");
  const key = keys[option.provider];
  if (!key) throw new AnalysisError("後台尚未設定這個服務的金鑰");
  const prompt = await buildPrompt(submissionId);
  const text = option.provider === "openai" ? await callOpenAI(key, option.id, prompt) : await callAnthropic(key, option.id, prompt);
  if (!text) throw new AnalysisError("模型沒有回傳內容", 502);
  return { content: text, model: option.id };
}
