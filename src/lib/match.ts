// Title-matching helpers (pure; unit-tested).
interface Matchable {
  title: { romaji: string | null; english: string | null; native: string | null };
  synonyms?: string[];
}

export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[−–—]/g, "-")
    .replace(/\b(season|part|the|a|an)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "high" when one of our names clearly corresponds to one of AniList's titles. */
export function matchConfidence(names: string[], media: Matchable): "high" | "low" {
  const theirs = [media.title.english, media.title.romaji, ...(media.synonyms ?? [])]
    .filter((x): x is string => Boolean(x))
    .map(norm)
    .filter(Boolean);
  const ours = names.map(norm).filter((n) => n.length >= 2);
  for (const a of ours) {
    for (const b of theirs) {
      if (a === b) return "high";
      const [short, long] = a.length <= b.length ? [a, b] : [b, a];
      if (short.length >= 5 && long.startsWith(short)) return "high";
      if (short.length >= 8 && long.includes(short)) return "high";
    }
  }
  return "low";
}
