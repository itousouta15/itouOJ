import type { ApcsLesson } from "@/lib/apcsCourseLessons";
import competition from "./newProblemLessons/data/competition.json" with { type: "json" };
import national1 from "./newProblemLessons/data/national1.json" with { type: "json" };
import national2 from "./newProblemLessons/data/national2.json" with { type: "json" };
import practice1 from "./newProblemLessons/data/practice1.json" with { type: "json" };
import practice2 from "./newProblemLessons/data/practice2.json" with { type: "json" };
import practice3 from "./newProblemLessons/data/practice3.json" with { type: "json" };
import practice4 from "./newProblemLessons/data/practice4.json" with { type: "json" };

import nov08562 from "./newProblemLessons/data/nov08-562-607.json" with { type: "json" };
import nov08608 from "./newProblemLessons/data/nov08-608-653.json" with { type: "json" };
import nov08654 from "./newProblemLessons/data/nov08-654-699.json" with { type: "json" };
import nov08700 from "./newProblemLessons/data/nov08-700-745.json" with { type: "json" };
import nov08746 from "./newProblemLessons/data/nov08-746-790.json" with { type: "json" };
import nov19d504 from "./newProblemLessons/data/nov19-d504-d529.json" with { type: "json" };
import nov19d530 from "./newProblemLessons/data/nov19-d530-d579.json" with { type: "json" };
import nov19d580 from "./newProblemLessons/data/nov19-d580-d629.json" with { type: "json" };
import nov19d630 from "./newProblemLessons/data/nov19-d630-d679.json" with { type: "json" };
import nov19d680 from "./newProblemLessons/data/nov19-d680-d729.json" with { type: "json" };

import deca001_a025 from "./newProblemLessons/data/dec-a001-a025.json" with { type: "json" };
import deca027_a049 from "./newProblemLessons/data/dec-a027-a049.json" with { type: "json" };
import deca050_a069 from "./newProblemLessons/data/dec-a050-a069.json" with { type: "json" };
import deca070_a085 from "./newProblemLessons/data/dec-a070-a085.json" with { type: "json" };
import decb497_b500 from "./newProblemLessons/data/dec-b497-b500.json" with { type: "json" };
import decb501_b520 from "./newProblemLessons/data/dec-b501-b520.json" with { type: "json" };
import decb521_b540 from "./newProblemLessons/data/dec-b521-b540.json" with { type: "json" };
import decb541_b560 from "./newProblemLessons/data/dec-b541-b560.json" with { type: "json" };
import decb561_b809 from "./newProblemLessons/data/dec-b561-b809.json" with { type: "json" };
import decb810_b829 from "./newProblemLessons/data/dec-b810-b829.json" with { type: "json" };
import decb830_b849 from "./newProblemLessons/data/dec-b830-b849.json" with { type: "json" };
import decb850_b869 from "./newProblemLessons/data/dec-b850-b869.json" with { type: "json" };
import decb870_b889 from "./newProblemLessons/data/dec-b870-b889.json" with { type: "json" };
import decb890_b909 from "./newProblemLessons/data/dec-b890-b909.json" with { type: "json" };
import decb910_b929 from "./newProblemLessons/data/dec-b910-b929.json" with { type: "json" };
import decb930_b949 from "./newProblemLessons/data/dec-b930-b949.json" with { type: "json" };
import decb950_b969 from "./newProblemLessons/data/dec-b950-b969.json" with { type: "json" };
import decb970_b989 from "./newProblemLessons/data/dec-b970-b989.json" with { type: "json" };
import decb990_b999 from "./newProblemLessons/data/dec-b990-b999.json" with { type: "json" };
import decd001_d011 from "./newProblemLessons/data/dec-d001-d011.json" with { type: "json" };

export const newProblemTopics = [
  { id: "basics", title: "輸入、判斷與統計" },
  { id: "simulation", title: "規則與狀態模擬" },
  { id: "strings", title: "字串處理" },
  { id: "sorting", title: "排序" },
  { id: "search", title: "搜尋與二分" },
  { id: "greedy", title: "貪心選擇" },
  { id: "dp", title: "動態規劃" },
  { id: "graphs", title: "圖論與路徑" },
  { id: "trees", title: "樹" },
  { id: "data-structures", title: "資料結構" },
  { id: "number-theory", title: "數論與計數" },
  { id: "geometry", title: "幾何與座標" },
] as const;

export type NewProblemLesson = ApcsLesson & {
  title: string;
  topic: (typeof newProblemTopics)[number]["id"];
  level: "easy" | "medium" | "hard";
  exampleKind?: "constructed";
  performanceNote?: string;
};

const authored = [competition, national1, national2, practice1, practice2, practice3, practice4, nov08562, nov08608, nov08654, nov08700, nov08746, nov19d504, nov19d530, nov19d580, nov19d630, nov19d680, deca001_a025, deca027_a049, deca050_a069, deca070_a085, decb497_b500, decb501_b520, decb521_b540, decb541_b560, decb561_b809, decb810_b829, decb830_b849, decb850_b869, decb870_b889, decb890_b909, decb910_b929, decb930_b949, decb950_b969, decb970_b989, decb990_b999, decd001_d011].flat();
export const newProblemLessons: Readonly<Record<string, NewProblemLesson>> =
  Object.fromEntries(authored.map((lesson) => [lesson.code, lesson as NewProblemLesson]));

export function getNewProblemLesson(code: string) {
  return Object.hasOwn(newProblemLessons, code) ? newProblemLessons[code] : undefined;
}

export function getNewProblemLessonHref(code: string) {
  return getNewProblemLesson(code) ? `/courses/practice/lessons/${code}` : undefined;
}

export type NewProblemCollection = "contest" | "practice";

// Use the authored source labels so an edit to the live title cannot move a lesson.
const contestLessonCodes = new Set([
  ...[...competition, ...national1, ...national2].map((lesson) => lesson.code),
  ...authored.filter(({ title }) => /資訊.{0,5}競賽|[初複決]賽|全國[：:賽]|競賽練習|^APCS\s+\d/.test(title)).map(({ code }) => code),
]);

export function getNewProblemCollection(code: string): NewProblemCollection {
  return contestLessonCodes.has(code) ? "contest" : "practice";
}

export function newProblemWhere(isAdmin = false, collection?: NewProblemCollection) {
  return {
    type: "PROGRAMMING" as const,
    problemCode: {
      in: Object.keys(newProblemLessons).filter((code) => !collection || getNewProblemCollection(code) === collection),
    },
    ...(isAdmin ? {} : { isPublic: true }),
  };
}

const topicOrder = new Map<string, number>(newProblemTopics.map((topic, index) => [topic.id, index]));
const levels = { easy: 0, medium: 1, hard: 2 };
export function compareNewProblemLessons(a: NewProblemLesson, b: NewProblemLesson) {
  return (topicOrder.get(a.topic) ?? 99) - (topicOrder.get(b.topic) ?? 99)
    || levels[a.level] - levels[b.level]
    || a.code.localeCompare(b.code);
}
