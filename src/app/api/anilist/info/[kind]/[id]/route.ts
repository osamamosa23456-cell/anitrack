import { fail, ok, publicRoute } from "@/lib/api";
import { getInfo, isInfoKind } from "@/lib/anilist-more";

export const GET = publicRoute(async (req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) => {
  const { kind, id } = await params;
  if (!isInfoKind(kind) || !Number.isInteger(Number(id))) return fail("Not found", 404);
  const page = Math.max(1, Number(new URL(req.url).searchParams.get("page")) || 1);
  return ok({ item: await getInfo(kind, Number(id), page) });
});
