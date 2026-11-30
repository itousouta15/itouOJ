import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canVerify, problemFieldsSchema, proposedCaseSchema } from "@/lib/verifier";
import RequestReviewForm from "@/components/RequestReviewForm";

export const dynamic = "force-dynamic";
const STATUS = { PENDING: "待核准", APPROVED: "已核准", REJECTED: "已駁回" } as const;
const PREVIEW_CHARS = 5_000;

export default async function VerifyRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/verify/requests/${id}`)}`);
  if (!canVerify(session)) notFound();
  const requestId = Number(id);
  if (!Number.isSafeInteger(requestId) || requestId <= 0) notFound();

  const req = await prisma.testCaseChangeRequest.findUnique({
    where: { id: requestId },
    include: {
      problem: { select: { id: true, title: true, problemCode: true, _count: { select: { testCases: true } } } },
      author: { select: { username: true, displayName: true } },
    },
  });
  if (!req) notFound();
  if (session.role !== "ADMIN" && req.authorId !== session.userId) notFound();

  let cases: z.infer<typeof proposedCaseSchema>[] = [];
  try {
    cases = z.array(proposedCaseSchema).parse(JSON.parse(req.proposed));
  } catch {
    /* 損毀的申請只能駁回 */
  }

  return (
    <>
      <Link href="/verify" className="text-sm text-blue hover:underline">← 驗題</Link>
      <header className="space-y-1">
        <h1 className="page-title">測資修改申請 #{req.id}</h1>
        <p className="text-xs leading-6 text-mute">
          <Link href={`/verify/problems/${req.problem.id}`} className="text-blue hover:underline">
            {req.problem.problemCode} {req.problem.title}
          </Link>{" "}
          · {STATUS[req.status as keyof typeof STATUS] ?? req.status} · 申請人 {req.author.displayName || req.author.username}
          <br />
          現有 {req.problem._count.testCases} 筆 → 申請後 {cases.length} 筆 ·{" "}
          {req.createdAt.toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}
        </p>
      </header>
      <section className="card p-4 sm:p-6">
        <h2 className="section-title">修改原因</h2>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-dim">{req.note}</p>
      </section>
      {req.status !== "PENDING" && (
        <section className="card p-4 sm:p-6">
          <h2 className="section-title">管理員處理</h2>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-dim">{req.adminNote || "（無備註）"}</p>
        </section>
      )}
      {req.proposedFields && (() => {
        let f: z.infer<typeof problemFieldsSchema> | null = null;
        try { f = problemFieldsSchema.parse(JSON.parse(req.proposedFields)); } catch { /* 損毀 */ }
        if (!f) return <p className="card p-4 text-sm text-[#ff6b6b]">題目欄位內容損毀，只能駁回。</p>;
        return (
          <section className="card space-y-2 p-4 sm:p-6">
            <h2 className="section-title">申請後的題目內容</h2>
            <p className="text-sm">
              {f.title}{f.title !== req.problem.title && <span className="text-mute">（原：{req.problem.title}）</span>}
            </p>
            <p className="text-xs text-mute">難度 {f.difficulty} · 時限 {f.timeLimitMs} ms · 記憶體 {f.memoryLimitMb} MB</p>
            <pre className="mono max-h-96 overflow-auto whitespace-pre-wrap break-words rounded bg-panel2 p-2 text-xs">{f.statement}</pre>
          </section>
        );
      })()}
      {session.role === "ADMIN" && req.status === "PENDING" && <RequestReviewForm id={req.id} />}
      <section className="space-y-3">
        <h2 className="section-title">申請後的測資</h2>
        {cases.map((c, i) => (
          <div key={i} className="card space-y-2 p-4">
            <div className="flex gap-2 text-xs text-mute">
              <span className="mono">#{i + 1}</span>
              <span>{c.isSample ? "範例" : "隱藏"}</span>
              {c.subtaskIndex != null && <span>子題 {c.subtaskIndex + 1}</span>}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <pre className="mono max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-panel2 p-2 text-xs">
                {c.input.slice(0, PREVIEW_CHARS)}
                {c.input.length > PREVIEW_CHARS && "\n…（已截斷）"}
              </pre>
              <pre className="mono max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-panel2 p-2 text-xs">
                {c.output.slice(0, PREVIEW_CHARS)}
                {c.output.length > PREVIEW_CHARS && "\n…（已截斷）"}
              </pre>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
