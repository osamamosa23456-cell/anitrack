import { ok, publicRoute } from "@/lib/api";
import { getGenres } from "@/lib/anilist";

export const GET = publicRoute(async () => ok({ genres: await getGenres() }));
