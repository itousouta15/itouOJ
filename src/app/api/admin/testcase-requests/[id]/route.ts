import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fieldsSignature, problemFieldsSchema, proposedCaseSchema, reviewRequestSchema, testCaseSignature, validateSubtaskIndexes } from "@/lib/verifier";

// 管理員核准／駁回驗題者的測資修改申請。核准會整批取代題目的測資。
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (session?.role !== "ADMIN") return Response.json({ error: "需要管理員權限" }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "申請不存在" }, { status: 404 });
  const parsed = reviewRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { action, adminNote } = parsed.data;

  const req = await prisma.testCaseChangeRequest.findUnique({ where: { id } });
  if (!req) return Response.json({ error: "申請不存在" }, { status: 404 });
  if (req.status !== "PENDING") return Response.json({ error: "這筆申請已處理過" }, { status: 409 });

  if (action === "reject") {
    const result = await prisma.testCaseChangeRequest.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "REJECTED", adminNote, reviewedById: session.userId, reviewedAt: new Date() },
    });
    if (!result.count) return Response.json({ error: "這筆申請已處理過" }, { status: 409 });
    return Response.json({ ok: true });
  }

  let raw: unknown;
  try {
    raw = JSON.parse(req.proposed);
  } catch {
    return Response.json({ error: "申請內容損毀，請駁回" }, { status: 422 });
  }
  const cases = z.array(proposedCaseSchema).safeParse(raw);
  if (!cases.success) return Response.json({ error: "申請內容損毀，請駁回" }, { status: 422 });

  let fields: z.infer<typeof problemFieldsSchema> | null = null;
  if (req.proposedFields) {
    try {
      const f = problemFieldsSchema.safeParse(JSON.parse(req.proposedFields));
      if (!f.success) throw new Error("bad");
      fields = f.data;
    } catch {
      return Response.json({ error: "申請內容損毀，請駁回" }, { status: 422 });
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.testCaseChangeRequest.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "APPROVED", adminNote, reviewedById: session.userId, reviewedAt: new Date() },
      });
      if (!claimed.count) throw new Error("ALREADY");
      const [subtasks, current] = await Promise.all([
        tx.subtask.findMany({ where: { problemId: req.problemId }, orderBy: { order: "asc" }, select: { id: true } }),
        tx.testCase.findMany({
          where: { problemId: req.problemId },
          orderBy: [{ order: "asc" }, { id: "asc" }],
          select: { input: true, output: true, isSample: true, subtaskId: true },
        }),
      ]);
      if (testCaseSignature(current) !== req.baseSignature) throw new Error("STALE");
      if (validateSubtaskIndexes(cases.data, subtasks.length)) throw new Error("SUBTASK");
      if (fields) {
        const cur = await tx.problem.findUnique({
          where: { id: req.problemId },
          select: { title: true, statement: true, difficulty: true, timeLimitMs: true, memoryLimitMb: true },
        });
        if (!cur) throw new Error("STALE");
        const curSig = fieldsSignature({ ...cur, difficulty: cur.difficulty as "easy" | "medium" | "hard" });
        if (curSig !== req.baseFieldsSignature) throw new Error("STALE");
        await tx.problem.update({ where: { id: req.problemId }, data: fields });
      }
      await tx.testCase.deleteMany({ where: { problemId: req.problemId } });
      await tx.testCase.createMany({
        data: cases.data.map((c, i) => ({
          problemId: req.problemId,
          input: c.input,
          output: c.output,
          isSample: c.isSample,
          order: i + 1,
          subtaskId: c.subtaskIndex != null ? subtasks[c.subtaskIndex].id : null,
        })),
      });
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (msg === "ALREADY") return Response.json({ error: "這筆申請已處理過" }, { status: 409 });
    if (msg === "STALE") return Response.json({ error: "題目在申請後已被修改，請駁回並請驗題者重新申請" }, { status: 409 });
    if (msg === "SUBTASK") return Response.json({ error: "題目子題已變更，請駁回並請驗題者重新申請" }, { status: 409 });
    throw error;
  }
  return Response.json({ ok: true });
}
