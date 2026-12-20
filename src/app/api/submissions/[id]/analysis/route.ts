import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAnalysisSession } from "@/lib/auth";
import { isAdminSameOrigin } from "@/lib/adminOrigin";
import { enforceRateLimit } from "@/lib/rateLimit";
import { loadAiKeys } from "@/lib/aiSettings";
import { AnalysisError, generateAnalysis, listModels } from "@/lib/aiAnalysis";

// AI 提交分析（在主站提交頁操作）：僅 ADMIN。
// 這裡刻意用 getAnalysisSession：管理員在主站保留 ADMIN 角色，但只限這個功能；
// 其他管理功能仍受 OJ_ADMIN_REQUIRE_HOST 限制。寫入一律需同源。
const saveSchema = z.object({
  content: z.string().trim().min(1, "分析內容不能是空的").max(30_000, "分析內容最多 30000 字元"),
  model: z.string().trim().min(1).max(120),
});
const actionSchema = z.object({ action: z.enum(["publish", "unpublish"]) });
const generateSchema = z.object({ model: z.string().min(1).max(200) });

const noStore = { "Cache-Control": "private, no-store" };
const GENERATE_LIMIT = 20;

async function admin(request: Request, params: Promise<{ id: string }>, mutating: boolean) {
  const session = await getAnalysisSession();
  if (session?.role !== "ADMIN") {
    return { error: Response.json({ error: "需要管理員權限" }, { status: 403 }) };
  }
  if (mutating && !isAdminSameOrigin(request)) {
    return { error: Response.json({ error: "來源不符" }, { status: 403 }) };
  }
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return { error: Response.json({ error: "找不到這筆提交" }, { status: 404 }) };
  }
  if (mutating) {
    const limited = enforceRateLimit(`submission-analysis:${session.userId}`, 60, 60_000);
    if (limited) return { error: limited };
  }
  return { session, id };
}

// 讀取目前的分析（含草稿）與可選模型。
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await admin(request, params, false);
  if (ctx.error) return ctx.error;
  const [analysis, { keys, defaultModel }] = await Promise.all([
    prisma.submissionAnalysis.findUnique({ where: { submissionId: ctx.id } }),
    loadAiKeys(),
  ]);
  const { options, errors } = await listModels(keys);
  const preferred = options.find((o) => o.id === defaultModel || o.value === defaultModel);
  return Response.json(
    { analysis, models: options, errors, defaultModel: (preferred ?? options[0])?.value ?? "" },
    { headers: noStore },
  );
}

// 按下「分析」才呼叫 AI；結果存成草稿（覆蓋舊的，已發布的也會退回草稿）。
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await admin(request, params, true);
  if (ctx.error) return ctx.error;
  const parsed = generateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "請選擇模型" }, { status: 400 });
  const limited = enforceRateLimit(`submission-analysis-generate:${ctx.session.userId}`, GENERATE_LIMIT, 3_600_000);
  if (limited) return limited;
  try {
    const { content, model } = await generateAnalysis(ctx.id, parsed.data.model);
    const data = { content, model, status: "DRAFT", publishedById: null, publishedAt: null };
    const analysis = await prisma.submissionAnalysis.upsert({
      where: { submissionId: ctx.id },
      create: { submissionId: ctx.id, createdById: ctx.session.userId, ...data },
      update: data,
    });
    return Response.json({ analysis }, { headers: noStore });
  } catch (error) {
    if (error instanceof AnalysisError) return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: error instanceof Error ? error.message : "分析失敗" }, { status: 502 });
  }
}

// 儲存（編輯）草稿。已發布的分析被修改後會退回草稿，必須重新驗證才會公開。
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await admin(request, params, true);
  if (ctx.error) return ctx.error;
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const submission = await prisma.submission.findUnique({ where: { id: ctx.id }, select: { id: true } });
  if (!submission) return Response.json({ error: "找不到這筆提交" }, { status: 404 });
  const data = { ...parsed.data, status: "DRAFT", publishedById: null, publishedAt: null };
  const analysis = await prisma.submissionAnalysis.upsert({
    where: { submissionId: ctx.id },
    create: { submissionId: ctx.id, createdById: ctx.session.userId, ...data },
    update: data,
  });
  return Response.json({ analysis }, { headers: noStore });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await admin(request, params, true);
  if (ctx.error) return ctx.error;
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "不支援的操作" }, { status: 400 });
  const publish = parsed.data.action === "publish";
  const { count } = await prisma.submissionAnalysis.updateMany({
    where: { submissionId: ctx.id },
    data: publish
      ? { status: "PUBLISHED", publishedById: ctx.session.userId, publishedAt: new Date() }
      : { status: "DRAFT", publishedById: null, publishedAt: null },
  });
  if (!count) return Response.json({ error: "這筆提交還沒有分析" }, { status: 404 });
  const analysis = await prisma.submissionAnalysis.findUnique({ where: { submissionId: ctx.id } });
  return Response.json({ analysis }, { headers: noStore });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await admin(request, params, true);
  if (ctx.error) return ctx.error;
  await prisma.submissionAnalysis.deleteMany({ where: { submissionId: ctx.id } });
  return Response.json({ ok: true }, { headers: noStore });
}
