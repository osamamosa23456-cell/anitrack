import { ok, publicRoute } from "@/lib/api";
import { getTags } from "@/lib/anilist-more";

export const dynamic = "force-dynamic";
export const GET = publicRoute(async () => ok({ tags: await getTags() }));
