import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";

// 管理後台（itouOJ-admin）讀取參賽者收件程式狀態。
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
    include: {
      participants: {
        include: { user: { select: { id: true, username: true, displayName: true } } },
        orderBy: { joinedAt: "asc" },
      },
    },
  });
  if (!contest) return Response.json({ error: "比賽不存在" }, { status: 404 });

  const counts = await prisma.submission.groupBy({
    by: ["userId"],
    where: { contestId },
    _count: { _all: true },
  });
  const countMap = new Map(counts.map((c) => [c.userId, c._count._all]));

  return Response.json(
    {
      contest: {
        id: contest.id,
        title: contest.title,
        startTime: contest.startTime.toISOString(),
        endTime: contest.endTime.toISOString(),
        freezeMinutes: contest.freezeMinutes,
      },
      rows: contest.participants.map((p) => ({
        userId: p.userId,
        username: p.user.username,
        name: p.user.displayName || p.user.username,
        readyAt: p.clientReadyAt?.toISOString() ?? null,
        host: p.clientHost,
        version: p.clientVersion,
        submissions: countMap.get(p.userId) ?? 0,
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
