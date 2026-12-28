import type { Prisma } from "@/generated/prisma/client";
import { toiPotentialProblemCatalog } from "@/lib/toiPotentialProblemCatalog";

export const toiPotentialLessonCodes = new Set(
  toiPotentialProblemCatalog.map((problem) => problem.code),
);
export const TOI_POTENTIAL_TAG = "TOI 歷屆";

// 只要題號有教學就給連結，不看標籤、也不用從課程進入。
export function getToiPotentialLessonHref(code: string) {
  return toiPotentialLessonCodes.has(code)
    ? `/courses/toi-potential/lessons/${code}`
    : undefined;
}

// 以題號區分潛力組與初學組；仍檢查題型與公開狀態。
export function toiPotentialProblemWhere(
  isAdmin = false,
): Prisma.ProblemWhereInput {
  return {
    type: "PROGRAMMING",
    problemCode: { in: [...toiPotentialLessonCodes] },
    ...(isAdmin ? {} : { isPublic: true }),
  };
}
