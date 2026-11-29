import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canVerify } from "@/lib/verifier";
import { REPORT_STATUSES } from "@/lib/reportSchema";

export const dynamic = "force-dynamic";

const REQUEST_STATUS = { PENDING: "待核准", APPROVED: "已核准", REJECTED: "已駁回" } as const;

export default async function VerifyHomePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login?next=/verify");
  if (!canVerify(session)) notFound();
  const isAdmin = session.role === "ADMIN";
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);

  const [problems, requests, reports] = await Promise.all([
    prisma.problem.findMany({
      where: {
        type: "PROGRAMMING",
        ...(q && { OR: [{ title: { contains: q } }, { problemCode: { contains: q } }] }),
      },
      orderBy: [{ problemCode: "asc" }, { id: "asc" }],
      take: 50,
      select: { id: true, problemCode: true, title: true, isPublic: true, _count: { select: { testCases: true } } },
    }),
    prisma.testCaseChangeRequest.findMany({
      where: isAdmin ? { status: "PENDING" } : { authorId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true, status: true, createdAt: true,
        problem: { select: { title: true, problemCode: true } },
        author: { select: { username: true } },
      },
    }),
    prisma.bugReport.findMany({
      where: { category: "PROBLEM", status: { in: ["OPEN", "IN_PROGRESS", "PENDING_APPROVAL"] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      select: { id: true, title: true, status: true, createdAt: true },
    }),
  ]);

  return (
    <>
      <h1 className="page-title">驗題</h1>
      <p className="text-sm text-dim">
        {isAdmin
          ? "這裡列出待核准的測資修改申請與題目回報；核准請進入各筆處理。"
          : "你可以查看所有題目的隱藏測資、申請修改測資，並處理題目／測資回報，最後由管理員核准。"}
      </p>

      <section className="card space-y-3 p-4 sm:p-6">
        <h2 className="section-title">{isAdmin ? "待核准的測資修改申請" : "我的測資修改申請"}</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-mute">目前沒有申請。</p>
        ) : (
          <ul className="divide-y divide-bd">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <Link href={`/verify/requests/${r.id}`} className="font-medium text-blue hover:underline">
                  #{r.id} {r.problem.problemCode} {r.problem.title}
                </Link>
                <span className="text-xs text-mute">
                  {isAdmin && `${r.author.username} · `}
                  {REQUEST_STATUS[r.status as keyof typeof REQUEST_STATUS] ?? r.status} ·{" "}
                  {r.createdAt.toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3 p-4 sm:p-6">
        <h2 className="section-title">待處理的題目／測資回報</h2>
        {reports.length === 0 ? (
          <p className="text-sm text-mute">目前沒有待處理的回報。</p>
        ) : (
          <ul className="divide-y divide-bd">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <Link href={`/reports/${r.id}`} className="font-medium text-blue hover:underline">
                  #{r.id} {r.title}
                </Link>
                <span className="text-xs text-mute">
                  {REPORT_STATUSES[r.status as keyof typeof REPORT_STATUSES] ?? r.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">題目與隱藏測資</h2>
          <form className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="搜尋題目名稱或代號" className="input" maxLength={80} />
            <button className="btn-secondary" type="submit">搜尋</button>
          </form>
        </div>
        <ul className="divide-y divide-bd">
          {problems.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <Link href={`/verify/problems/${p.id}`} className="font-medium text-blue hover:underline">
                {p.problemCode} {p.title}
              </Link>
              <span className="text-xs text-mute">
                {p._count.testCases} 筆測資 · {p.isPublic ? "公開" : "未公開"}
              </span>
            </li>
          ))}
          {problems.length === 0 && <li className="py-2 text-sm text-mute">找不到題目。</li>}
        </ul>
        {problems.length === 50 && <p className="text-xs text-mute">只顯示前 50 筆，請用搜尋縮小範圍。</p>}
      </section>
    </>
  );
}
