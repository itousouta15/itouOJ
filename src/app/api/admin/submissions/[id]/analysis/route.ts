import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { isAdminSameOrigin } from "@/lib/adminOrigin";
import { enforceRateLimit } from "@/lib/rateLimit";

// 管理後台（itouOJ-admin）用：AI 提交分析的草稿、驗證發布與撤回。僅 ADMIN。
const saveSchema = z.object({
  content: z.string().trim().min(1, "分析內容不能是空的").max(30_000, "分析內容最多 30000 字元"),
  model: z.string().trim().min(1).max(120),
});
const actionSchema = z.object({ action: z.enum(["publish", "unpublish"]) });

const noStore = { "Cache-Control": "private, no-store" };

async function admin(request: Request, params: Promise<{ id: string }>, mutating: boolean) {
  const session = await getSession();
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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await admin(request, params, false);
  if (ctx.error) return ctx.error;
  const analysis = await prisma.submissionAnalysis.findUnique({ where: { submissionId: ctx.id } });
  return Response.json({ analysis }, { headers: noStore });
}

// 儲存（新增或覆蓋）草稿。已發布的分析被修改後會退回草稿，必須重新驗證才會公開。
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
