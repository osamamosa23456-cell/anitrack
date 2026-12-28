import { fail, ok, publicRoute } from "@/lib/api";
import { getSchedule } from "@/lib/anilist-more";

export const GET = publicRoute(async (req: Request) => {
  const u = new URL(req.url).searchParams;
  const from = Number(u.get("from")), to = Number(u.get("to"));
  if (!Number.isInteger(from) || !Number.isInteger(to) || to <= from || to - from > 2 * 86400) return fail("Invalid dates");
  return ok({ airing: await getSchedule(from, to) });
});
