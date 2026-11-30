import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rateLimit";
import { changeRequestSchema, fieldsSignature, isVerifier, testCaseSignature, validateSubtaskIndexes } from "@/lib/verifier";

// 驗題者送出測資修改申請（只有驗題者；管理員直接在後台改題目）。
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !isVerifier(session)) return Response.json({ error: "需要驗題者權限" }, { status: 403 });
  const limited = enforceRateLimit(`testcase-request:${session.userId}`, 20, 60_000);
  if (limited) return limited;

  const problemId = Number((await params).id);
  if (!Number.isSafeInteger(problemId) || problemId <= 0) {
    return Response.json({ error: "題目不存在" }, { status: 404 });
  }
  const parsed = changeRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });

  const problem = await prisma.problem.findUnique({
    where: { id: problemId },
    select: {
      id: true,
      type: true,
      title: true,
      statement: true,
      difficulty: true,
      timeLimitMs: true,
      memoryLimitMb: true,
      subtasks: { select: { id: true } },
      testCases: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: { input: true, output: true, isSample: true, subtaskId: true },
      },
    },
  });
  if (!problem || problem.type !== "PROGRAMMING") return Response.json({ error: "題目不存在" }, { status: 404 });

  const subtaskError = validateSubtaskIndexes(parsed.data.testCases, problem.subtasks.length);
  if (subtaskError) return Response.json({ error: subtaskError }, { status: 400 });
  const fields = parsed.data.fields;
  if (fields && fields.statement.length > 500_000) return Response.json({ error: "題敘過長" }, { status: 413 });
  const total = parsed.data.testCases.reduce((n, c) => n + c.input.length + c.output.length, 0);
  if (total > 8_000_000) return Response.json({ error: "測資總量過大" }, { status: 413 });

  const created = await prisma.testCaseChangeRequest.create({
    data: {
      problemId,
      authorId: session.userId,
      note: parsed.data.note,
      proposed: JSON.stringify(parsed.data.testCases),
      baseSignature: testCaseSignature(problem.testCases),
      ...(fields && {
        proposedFields: JSON.stringify(fields),
        baseFieldsSignature: fieldsSignature({
          title: problem.title,
          statement: problem.statement,
          difficulty: problem.difficulty as "easy" | "medium" | "hard",
          timeLimitMs: problem.timeLimitMs,
          memoryLimitMb: problem.memoryLimitMb,
        }),
      }),
    },
    select: { id: true },
  });
  return Response.json({ id: created.id }, { status: 201 });
}
