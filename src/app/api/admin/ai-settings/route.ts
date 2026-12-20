import { z } from "zod";
import { getSession } from "@/lib/auth";
import { isAdminSameOrigin } from "@/lib/adminOrigin";
import { enforceRateLimit } from "@/lib/rateLimit";
import { describeAiSettings, loadAiKeys, saveAiSettings } from "@/lib/aiSettings";
import { clearModelCache, listModels } from "@/lib/aiAnalysis";

// 後台設定 AI 服務金鑰與預設模型。使用標準 getSession：只有 admin 網域的管理員可用。
// 金鑰只寫不讀：回應只有「是否已設定」和末四碼。
const key = z.string().trim().min(20, "金鑰長度不正確").max(400, "金鑰長度不正確")
  .regex(/^[\x21-\x7e]+$/, "金鑰不可包含空白或特殊字元");
const schema = z.object({
  anthropicKey: key.nullable().optional(),
  openaiKey: key.nullable().optional(),
  defaultModel: z.string().trim().max(200).nullable().optional(),
});

const noStore = { "Cache-Control": "private, no-store" };
// 獨立後台讀取這個 API 的逾時是 5 秒；模型清單查詢須在那之前結束，
// 否則有一家服務變慢時整個 AI 設定頁會打不開，連金鑰都無法更換或移除。
const MODEL_LIST_TIMEOUT_MS = 3_500;

async function snapshot() {
  const [settings, { keys }] = await Promise.all([describeAiSettings(), loadAiKeys()]);
  const { options, errors } = await listModels(keys, { timeoutMs: MODEL_LIST_TIMEOUT_MS });
  return { ...settings, models: options, errors };
}

export async function GET() {
  const session = await getSession();
  if (session?.role !== "ADMIN") return Response.json({ error: "需要管理員權限" }, { status: 403 });
  return Response.json(await snapshot(), { headers: noStore });
}

export async function PUT(request: Request) {
  const session = await getSession();
  if (session?.role !== "ADMIN") return Response.json({ error: "需要管理員權限" }, { status: 403 });
  if (!isAdminSameOrigin(request)) return Response.json({ error: "來源不符" }, { status: 403 });
  const limited = enforceRateLimit(`ai-settings:${session.userId}`, 30, 60_000);
  if (limited) return limited;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  await saveAiSettings(parsed.data, session.userId);
  clearModelCache();
  return Response.json(await snapshot(), { headers: noStore });
}
