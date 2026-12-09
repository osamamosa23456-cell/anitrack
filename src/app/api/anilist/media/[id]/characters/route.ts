import { ok, fail, publicRoute } from "@/lib/api";
import { getCharacters } from "@/lib/anilist";

export const GET = publicRoute(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return fail("Invalid id");
  const page = Math.max(1, Number(new URL(req.url).searchParams.get("page") ?? 1) || 1);
  return ok(await getCharacters(id, page));
});
