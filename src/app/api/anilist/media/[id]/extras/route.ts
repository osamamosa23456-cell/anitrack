import { fail, ok, publicRoute } from "@/lib/api";
import { getExtras } from "@/lib/anilist-more";

export const GET = publicRoute(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = Number((await params).id);
  return Number.isInteger(id) ? ok({ extra: await getExtras(id) }) : fail("Invalid id");
});
