import type { Metadata } from "next";
import NewProblemCourseIndex, { type NewProblemCourseSearchParams } from "@/components/NewProblemCourseIndex";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "比賽題庫" };

export default function CompetitionCoursePage({ searchParams }: { searchParams: NewProblemCourseSearchParams }) {
  return <NewProblemCourseIndex collection="contest" searchParams={searchParams} />;
}
