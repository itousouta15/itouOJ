import type { Prisma } from "@/generated/prisma/client";
import { cpeProblemCatalog } from "@/lib/cpeProblemCatalog";

export const cpeLessonCodes = new Set(
  cpeProblemCatalog.map((problem) => problem.code),
);

// 只要題號有教學就給連結，不看標籤、也不用從課程進入。
export function getCpeLessonHref(code: string) {
  return cpeLessonCodes.has(code) ? `/courses/cpe/lessons/${code}` : undefined;
}

// 以題號判斷；仍檢查題型與公開狀態，隱藏或已刪除的題目不會因為內建教學而外流。
export function cpeProblemWhere(isAdmin = false): Prisma.ProblemWhereInput {
  return {
    type: "PROGRAMMING",
    problemCode: { in: [...cpeLessonCodes] },
    ...(isAdmin ? {} : { isPublic: true }),
  };
}
