import { ok, fail, withUser } from "@/lib/api";
import { loadProfile } from "@/lib/profile";

export const GET = withUser(async ({ supabase, user }) => ok({ profile: await loadProfile(supabase, user.id), email: user.email }));

export const PATCH = withUser(async ({ supabase, user }, req: Request) => {
  const body = await req.json();
  const patch: Record<string, unknown> = {};
  if (typeof body.display_name === "string") patch.display_name = body.display_name.slice(0, 60);
  if (["dark", "light"].includes(body.theme)) patch.theme = body.theme;
  if (["none", "minor", "all"].includes(body.spoiler_level)) patch.spoiler_level = body.spoiler_level;
  if (["english", "romaji"].includes(body.title_language)) patch.title_language = body.title_language;
  if (body.preferences && typeof body.preferences === "object") {
    const p = body.preferences;
    const list = (x: unknown) => (Array.isArray(x) ? x.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 40) : []);
    patch.preferences = {
      referenceAnime: list(p.referenceAnime),
      likes: list(p.likes),
      dislikes: list(p.dislikes),
      romance: String(p.romance ?? "").slice(0, 300),
      preferredFromYear: p.preferredFromYear ? Number(p.preferredFromYear) : null,
      prefersMultipleSeasons: Boolean(p.prefersMultipleSeasons),
      notes: String(p.notes ?? "").slice(0, 2000),
    };
  }
  if (!Object.keys(patch).length) return fail("Nothing to update");
  const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (error) return fail(error.message, 500);
  return ok({ profile: await loadProfile(supabase, user.id) });
});
