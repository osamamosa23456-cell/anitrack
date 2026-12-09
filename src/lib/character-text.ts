// Parses AniList character descriptions (pure; unit-tested).
// AniList marks spoilers as ~!hidden text!~ inside a Markdown-like description.
// We swap each spoiler for a placeholder link "[spoiler](#spoiler-N)" so the
// surrounding text can be rendered as Markdown and each spoiler shown as a
// tap-to-reveal chip.

export interface ParsedDescription {
  markdown: string;
  spoilers: string[];
}

export function parseCharacterDescription(raw: string | null | undefined): ParsedDescription {
  if (!raw) return { markdown: "", spoilers: [] };
  const spoilers: string[] = [];
  let text = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(i|em)>/gi, "_")
    .replace(/<\/?(b|strong)>/gi, "**")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&");

  text = text.replace(/~!([\s\S]*?)!~/g, (_m, inner: string) => {
    const content = inner.trim();
    if (!content) return "";
    spoilers.push(content);
    return `[spoiler](#spoiler-${spoilers.length - 1})`;
  });
  // An unclosed spoiler marker hides everything after it.
  const open = text.indexOf("~!");
  if (open !== -1) {
    const rest = text.slice(open + 2).trim();
    text = text.slice(0, open);
    if (rest) {
      spoilers.push(rest);
      text += `[spoiler](#spoiler-${spoilers.length - 1})`;
    }
  }
  text = text.replace(/!~/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return { markdown: text, spoilers };
}

export function formatBirthday(d: { year: number | null; month: number | null; day: number | null } | null | undefined): string | null {
  if (!d?.month) return null;
  const month = new Date(2000, d.month - 1, 1).toLocaleString("en", { month: "long" });
  return [d.day, month, d.year].filter(Boolean).join(" ");
}

export const ROLE_LABEL: Record<string, string> = { MAIN: "Main", SUPPORTING: "Supporting", BACKGROUND: "Background" };
