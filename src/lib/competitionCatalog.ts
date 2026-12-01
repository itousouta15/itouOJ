import { getNewProblemCourseProblems } from "@/lib/newProblemCourseData";
import { newProblemTopics } from "@/lib/newProblemLessons";
import { paginate } from "@/lib/pagination";

export async function getPublicCompetitionCatalog(params: URLSearchParams) {
  const query = (params.get("q") ?? "").trim().slice(0, 100).toLowerCase();
  const rawTopic = params.get("topic");
  const topic = newProblemTopics.some(({ id }) => id === rawTopic) ? rawTopic : null;
  const rawLevel = params.get("level");
  const level = rawLevel && ["easy", "medium", "hard"].includes(rawLevel) ? rawLevel : null;
  const problems = await getNewProblemCourseProblems(false, "contest");
  const matches = problems.filter(({ problemCode, title, lesson }) =>
    (!topic || lesson.topic === topic) && (!level || lesson.level === level) &&
    (!query || `${problemCode} ${title} ${lesson.concept}`.toLowerCase().includes(query)),
  );
  const { pageItems, currentPage, totalPages } = paginate(matches, params.get("page"), 24);
  return {
    total: problems.length,
    matched: matches.length,
    page: currentPage,
    pages: totalPages,
    topics: newProblemTopics,
    lessons: pageItems.map(({ problemCode, title, lesson }) => ({
      code: problemCode, title, topic: lesson.topic, level: lesson.level,
    })),
  };
}
