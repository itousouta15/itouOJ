import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rateLimit";
import { readReportJson, reportErrorResponse } from "@/lib/reportRequest";
import { isVerifier, reportVerifySchema } from "@/lib/verifier";

// 驗題者處理題目回報：先「認領」進入處理中，修好後「提交」，交給管理員最後核准。
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !isVerifier(session)) return Response.json({ error: "需要驗題者權限" }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "找不到這筆回報" }, { status: 404 });
  const limited = enforceRateLimit(`bug-report-verifier:${session.userId}`, 60, 60_000);
  if (limited) return limited;
  try {
    const parsed = reportVerifySchema.safeParse(await readReportJson(request));
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
    const { action, note, expectedUpdatedAt } = parsed.data;

    const report = await prisma.bugReport.findUnique({
      where: { id },
      select: { category: true, status: true },
    });
    if (!report || report.category !== "PROBLEM") return Response.json({ error: "找不到這筆回報" }, { status: 404 });
    if (report.status === "RESOLVED" || report.status === "CLOSED") {
      return Response.json({ error: "這筆回報已結案" }, { status: 409 });
    }
    const pending = report.status === "PENDING_APPROVAL";
    if (pending && (action === "claim" || action === "submit")) {
      return Response.json({ error: "已送交管理員，等待核准；可修改說明或撤回" }, { status: 409 });
    }
    if (!pending && action === "withdraw") {
      return Response.json({ error: "這筆回報目前沒有送審" }, { status: 409 });
    }
    if (action === "update" && report.status === "OPEN") {
      return Response.json({ error: "請先認領這筆回報" }, { status: 409 });
    }

    const nextStatus =
      action === "submit" ? "PENDING_APPROVAL" : action === "update" ? report.status : "IN_PROGRESS";
    const updated = await prisma.bugReport.updateMany({
      where: { id, updatedAt: new Date(expectedUpdatedAt) },
      data: {
        status: nextStatus,
        verifierId: session.userId,
        ...(action === "submit" || action === "update" ? { verifierNote: note } : {}),
        updatedAt: new Date(Math.max(Date.now(), Date.parse(expectedUpdatedAt) + 1)),
      },
    });
    if (!updated.count) return Response.json({ error: "回報已被更新，請重新整理後再處理" }, { status: 409 });
    return Response.json({ ok: true });
  } catch (error) {
    return reportErrorResponse(error);
  }
}
