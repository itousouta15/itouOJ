import { getPublicCompetitionCatalog } from "@/lib/competitionCatalog";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return Response.json(await getPublicCompetitionCatalog(new URL(request.url).searchParams), {
    headers: { "Cache-Control": "no-store" },
  });
}
