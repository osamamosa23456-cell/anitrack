import { ok, fail, publicRoute } from "@/lib/api";
import { getMedia } from "@/lib/anilist";

export const GET = publicRoute(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return fail("Invalid id");
  const media = await getMedia(id, true);
  return media ? ok({ media }) : fail("Title not found", 404);
});
