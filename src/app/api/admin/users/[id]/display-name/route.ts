import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { isAdminSameOrigin } from "@/lib/adminOrigin";

const schema = z.object({
  displayName: z.string().trim().max(30, "顯示名稱最多 30 個字元"),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if ((await getSession())?.role !== "ADMIN") {
    return Response.json({ error: "需要管理員權限" }, { status: 403 });
  }
  if (!isAdminSameOrigin(request)) {
    return Response.json({ error: "來源不符" }, { status: 403 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "顯示名稱必須是 30 個字元以內的文字" }, { status: 400 });
  }

  const { id } = await params;
  const displayName = parsed.data.displayName || null;
  const { count } = await prisma.user.updateMany({ where: { id }, data: { displayName } });
  if (count === 0) {
    return Response.json({ error: "使用者不存在" }, { status: 404 });
  }
  return Response.json({ ok: true, displayName });
}
