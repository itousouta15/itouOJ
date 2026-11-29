import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { toScoreMode } from "@/lib/contest";
import { toTaipeiInputValue } from "@/lib/contestTime";

// 相容舊版玩家站，所有主辦人與管理員權限由同一套 handler 驗證。
export { PUT, DELETE } from "@/app/api/contests/[id]/manage/route";

// 管理後台（itouOJ-admin）讀取單一比賽的編輯資料。
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if ((await getSession())?.role !== "ADMIN") {
    return Response.json({ error: "需要管理員權限" }, { status: 403 });
  }
  const contestId = Number((await params).id);
  if (!Number.isInteger(contestId)) {
    return Response.json({ error: "無效的比賽 ID" }, { status: 400 });
  }
  const contest = await prisma.contest.findUnique({
    where: { id: contestId },
    include: { problems: { orderBy: [{ order: "asc" }, { id: "asc" }] } },
  });
  if (!contest) return Response.json({ error: "比賽不存在" }, { status: 404 });
  return Response.json(
    {
      contest: {
        id: contest.id,
        title: contest.title,
        description: contest.description,
        startTime: toTaipeiInputValue(contest.startTime),
        endTime: toTaipeiInputValue(contest.endTime),
        startAt: contest.startTime.toISOString(),
        endAt: contest.endTime.toISOString(),
        freezeMinutes: contest.freezeMinutes,
        scoreMode: toScoreMode(contest.scoreMode),
        allowedLanguages: contest.allowedLanguages,
        isPublic: contest.isPublic,
        joinCode: contest.joinCode ?? "",
        allowEarlyProblemDownload: contest.allowEarlyProblemDownload,
        revealedAt: contest.revealedAt?.toISOString() ?? null,
        problems: contest.problems.map((p) => ({ problemId: p.problemId, label: p.label })),
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
