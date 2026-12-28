import { cache } from "react";
import { prisma } from "@/lib/db";
import { compareNewProblemLessons, getNewProblemLesson, newProblemWhere, type NewProblemCollection } from "@/lib/newProblemLessons";

// 題庫代碼已超過 SQLite 的參數上限：findMany 會自動分批查詢，count 不會（會直接報錯），
// 所以用 findMany 取 id 再算數量。
export async function countNewProblemCourseProblems(isAdmin: boolean, collection?: NewProblemCollection) {
  const problems = await prisma.problem.findMany({ where: newProblemWhere(isAdmin, collection), select: { id: true } });
  return problems.length;
}

// The live problem remains authoritative for visibility, type and title.
// Authored data alone must never expose a removed or private problem.
export const getNewProblemCourseProblems = cache(async (isAdmin: boolean, collection?: NewProblemCollection) => {
  const problems = await prisma.problem.findMany({
    where: newProblemWhere(isAdmin, collection),
    select: { id: true, problemCode: true, title: true, isPublic: true },
  });
  return problems.flatMap((problem) => {
    const lesson = problem.problemCode ? getNewProblemLesson(problem.problemCode) : undefined;
    return lesson ? [{ ...problem, problemCode: lesson.code, lesson }] : [];
  }).sort((a, b) => compareNewProblemLessons(a.lesson, b.lesson));
});
