import { fail, ok, publicRoute } from "@/lib/api";
import { searchPeople, type PeopleKind } from "@/lib/anilist-more";

export const GET = publicRoute(async (req: Request) => {
  const u = new URL(req.url).searchParams;
  const kind = u.get("kind") ?? "";
  if (!["characters", "staff", "studios"].includes(kind)) return fail("Unknown kind");
  return ok(await searchPeople(kind as PeopleKind, u.get("q")?.trim() || undefined, Math.max(1, Number(u.get("page")) || 1)));
});
