import { prisma } from "@/lib/db";
import { getAnalysisSession, getSession } from "@/lib/auth";
import { isContestRevealed } from "@/lib/contest";
import { canViewAllSubmissions } from "@/lib/submissionAccess";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const submissionId = Number(id);
  if (!Number.isInteger(submissionId)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }

  const statusOnly = new URL(request.url).searchParams.get("view") === "status";
  if (statusOnly) {
    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: {
        id: true,
        userId: true,
        contestId: true,
        status: true,
        score: true,
        timeMs: true,
        memoryKb: true,
        problem: { select: { title: true } },
        contest: true,
      },
    });
    if (!submission) {
      return Response.json({ error: "not found" }, { status: 404 });
    }

    const session = await getSession();
    const isOwner = session?.userId === submission.userId;
    const isAdmin = canViewAllSubmissions(session);
    if (
      submission.contest &&
      !isContestRevealed(submission.contest) &&
      !isOwner &&
      !isAdmin
    ) {
      return Response.json({
        id: submission.id,
        contestId: submission.contestId,
        hidden: true,
      });
    }

    return Response.json({
      id: submission.id,
      status: submission.status,
      score: submission.score,
      timeMs: submission.timeMs,
      memoryKb: submission.memoryKb,
      problemTitle: submission.problem.title,
    });
  }

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      user: { select: { username: true } },
      problem: {
        select: {
          id: true,
          problemCode: true,
          title: true,
          type: true,
          paper: true,
          sourceNumber: true,
          category: true,
          options: true,
          answerIndex: true,
          explanation: true,
          subtasks: {
            orderBy: { order: "asc" },
            select: { order: true, points: true },
          },
        },
      },
      contest: true,
      analysis: { select: { content: true, model: true, status: true, publishedAt: true } },
      results: {
        orderBy: { order: "asc" },
        include: {
          testCase: { select: { input: true, output: true, isSample: true } },
        },
      },
    },
  });
  if (!submission) {
    return Response.json({ error: "not found" }, { status: 404 });
  }

  const session = await getSession();
  const isOwner = session?.userId === submission.userId;
  const isAdmin = canViewAllSubmissions(session);

  // 比賽期間（或結束後尚未公開）不給非本人/非管理員看到戰績，避免洩漏即時排名
  if (
    submission.contest &&
    !isContestRevealed(submission.contest) &&
    !isOwner &&
    !isAdmin
  ) {
    return Response.json({
      id: submission.id,
      contestId: submission.contestId,
      hidden: true,
    });
  }

  // 管理員（在主站也保留 ADMIN）才會看到「分析」操作面板與草稿
  const canManageAnalysis = (await getAnalysisSession())?.role === "ADMIN";

  const isRecognition = submission.problem.type === "RECOGNITION";
  const canSee = isOwner || isAdmin;

  return Response.json({
    id: submission.id,
    username: submission.user.username,
    problem: {
      id: submission.problem.id,
      problemCode: submission.problem.problemCode,
      title: submission.problem.title,
      type: submission.problem.type,
      paper: submission.problem.paper,
      sourceNumber: submission.problem.sourceNumber,
      category: submission.problem.category,
      // 選項是題目本身的一部分（公開）；正確答案與解析只有本人/管理員看得到
      options: isRecognition
        ? JSON.parse(submission.problem.options ?? "[]")
        : null,
      answerIndex: isRecognition && canSee ? submission.problem.answerIndex : null,
      explanation: isRecognition && canSee ? submission.problem.explanation : null,
      subtasks: submission.problem.subtasks,
    },
    language: submission.language,
    status: submission.status,
    score: submission.score,
    timeMs: submission.timeMs,
    memoryKb: submission.memoryKb,
    createdAt: submission.createdAt,
    results: submission.results.map((r) => {
      // 測資內容只給本人／管理員看，而且只給範例測資——非範例測資留給學生
      // 自己去想，也避免有人靠翻別人的提交紀錄把隱藏測資的內容湊出來。
      const canSeeTestCase = (isOwner || isAdmin) && r.testCase?.isSample;
      return {
        order: r.order,
        subtaskOrder: r.subtaskOrder,
        verdict: r.verdict,
        timeMs: r.timeMs,
        memoryKb: r.memoryKb,
        input: canSeeTestCase ? r.testCase!.input : null,
        expectedOutput: canSeeTestCase ? r.testCase!.output : null,
        actualOutput: canSeeTestCase ? r.actualOutput : null,
      };
    }),
    // 程式碼與編譯錯誤只有本人和管理員看得到
    code: isOwner || isAdmin ? submission.code : null,
    compileError: isOwner || isAdmin ? submission.compileError : null,
    // AI 提交分析：只有管理員驗證並發布後，本人（與管理員）才看得到；草稿不外洩
    analysis:
      canSee && submission.analysis?.status === "PUBLISHED"
        ? {
            content: submission.analysis.content,
            model: submission.analysis.model,
            publishedAt: submission.analysis.publishedAt,
          }
        : null,
    canManageAnalysis,
    // 識別題：選擇的選項只有本人/管理員看得到（等同程式碼的隱私等級）
    selectedIndex: isRecognition && canSee ? submission.selectedIndex : null,
  });
}
