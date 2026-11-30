import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canVerify, isVerifier } from "@/lib/verifier";
import TestCaseChangeForm from "@/components/TestCaseChangeForm";

export const dynamic = "force-dynamic";
const PREVIEW_CHARS = 20_000;

export default async function VerifyProblemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/verify/problems/${id}`)}`);
  if (!canVerify(session)) notFound();
  const problemId = Number(id);
  if (!Number.isSafeInteger(problemId) || problemId <= 0) notFound();

  const problem = await prisma.problem.findUnique({
    where: { id: problemId },
    select: {
      id: true, title: true, statement: true, difficulty: true, timeLimitMs: true, memoryLimitMb: true,
      problemCode: true, type: true, isPublic: true,
      subtasks: { orderBy: { order: "asc" }, select: { id: true, points: true } },
      testCases: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: { id: true, input: true, output: true, isSample: true, subtaskId: true },
      },
    },
  });
  if (!problem || problem.type !== "PROGRAMMING") notFound();

  const subtaskIndex = new Map(problem.subtasks.map((s, i) => [s.id, i]));
  const cases = problem.testCases.map((t) => ({
    input: t.input,
    output: t.output,
    isSample: t.isSample,
    subtaskIndex: t.subtaskId != null ? (subtaskIndex.get(t.subtaskId) ?? null) : null,
  }));
  const pending = await prisma.testCaseChangeRequest.count({ where: { problemId, status: "PENDING" } });

  return (
    <>
      <Link href="/verify" className="text-sm text-blue hover:underline">← 驗題</Link>
      <header className="space-y-1">
        <h1 className="page-title">{problem.problemCode} {problem.title}</h1>
        <p className="text-xs text-mute">
          共 {cases.length} 筆測資（含隱藏）{problem.subtasks.length > 0 && ` · ${problem.subtasks.length} 個子題`}
          {pending > 0 && ` · 另有 ${pending} 筆待核准的修改申請`}
          {" · "}
          <Link href={`/problems/${problem.id}`} className="text-blue hover:underline">前往題目頁</Link>
        </p>
      </header>

      <section className="space-y-3">
        {problem.testCases.map((t, i) => (
          <div key={t.id} className="card space-y-2 p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
              <span className="mono">#{i + 1}</span>
              <span className={t.isSample ? "vbadge vbadge-green" : "vbadge vbadge-gray"}>
                {t.isSample ? "範例" : "隱藏"}
              </span>
              {t.subtaskId != null && <span>子題 {(subtaskIndex.get(t.subtaskId) ?? 0) + 1}</span>}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs text-dim">輸入</p>
                <pre className="mono max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-panel2 p-2 text-xs">
                  {t.input.slice(0, PREVIEW_CHARS)}
                  {t.input.length > PREVIEW_CHARS && `\n…（已截斷，共 ${t.input.length} 字元）`}
                </pre>
              </div>
              <div>
                <p className="mb-1 text-xs text-dim">預期輸出</p>
                <pre className="mono max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-panel2 p-2 text-xs">
                  {t.output.slice(0, PREVIEW_CHARS)}
                  {t.output.length > PREVIEW_CHARS && `\n…（已截斷，共 ${t.output.length} 字元）`}
                </pre>
              </div>
            </div>
          </div>
        ))}
        {cases.length === 0 && <p className="text-sm text-mute">這題還沒有測資。</p>}
      </section>

      {isVerifier(session) && (
        <TestCaseChangeForm
          problemId={problem.id}
          initial={cases}
          subtaskCount={problem.subtasks.length}
          initialFields={{
            title: problem.title,
            statement: problem.statement,
            difficulty: problem.difficulty as "easy" | "medium" | "hard",
            timeLimitMs: problem.timeLimitMs,
            memoryLimitMb: problem.memoryLimitMb,
          }}
        />
      )}
    </>
  );
}
