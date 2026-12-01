import type { Metadata } from "next";
import NewProblemCourseIndex, { type NewProblemCourseSearchParams } from "@/components/NewProblemCourseIndex";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "專題與練習逐題教學" };

export default function PracticeCoursePage({ searchParams }: { searchParams: NewProblemCourseSearchParams }) {
  return <NewProblemCourseIndex collection="practice" searchParams={searchParams} />;
}
