// Your existing anime history, imported on first sign-in.
// `query` is the search string sent to AniList to find the right title;
// `aliases` are extra names used to judge whether the match is confident.
import type { EntryStatus, Preferences } from "./types.ts";

export interface SeedEntry {
  title: string;
  query: string;
  aliases?: string[];
  status: EntryStatus;
  progress?: number;
  score?: number;
  notes?: string;
  importNote?: string;
}

const C: EntryStatus = "COMPLETED";
const SEASON_NOTE = "Imported as Completed. Matched to the first season. If you watched later seasons, add them from this anime's page.";

export const SEED_ENTRIES: SeedEntry[] = [
  { title: "That Time I Got Reincarnated as a Slime", query: "Tensei Shitara Slime Datta Ken", aliases: ["Tensura"], status: C, importNote: SEASON_NOTE },
  { title: "The Water Magician", query: "Mizu Zokusei no Mahou Tsukai", status: C, notes: "Found it calming and enjoyable." },
  { title: "My Teen Romantic Comedy SNAFU", query: "Yahari Ore no Seishun Love Comedy wa Machigatteiru", aliases: ["Oregairu"], status: C, importNote: SEASON_NOTE },
  { title: "Attack on Titan", query: "Shingeki no Kyojin", status: C, importNote: SEASON_NOTE },
  { title: "Seirei Gensouki: Spirit Chronicles", query: "Seirei Gensouki", aliases: ["Spirit Chronicles"], status: C, importNote: SEASON_NOTE },
  { title: "Is It Wrong to Try to Pick Up Girls in a Dungeon?", query: "Dungeon ni Deai wo Motomeru no wa Machigatteiru Darou ka", aliases: ["DanMachi"], status: C, importNote: SEASON_NOTE },
  { title: "Re:Zero − Starting Life in Another World", query: "Re:Zero kara Hajimeru Isekai Seikatsu", aliases: ["Re:Zero"], status: C, importNote: SEASON_NOTE },
  { title: "Boarding School Juliet", query: "Kishuku Gakkou no Juliet", status: C },
  { title: "Kaguya-sama: Love Is War", query: "Kaguya-sama wa Kokurasetai", status: C, importNote: SEASON_NOTE },
  { title: "Blue Box", query: "Ao no Hako", status: C },
  { title: "More Than a Married Couple, But Not Lovers", query: "Fuufu Ijou, Koibito Miman", status: C },
  { title: "My Dress-Up Darling", query: "Sono Bisque Doll wa Koi wo Suru", status: C, importNote: SEASON_NOTE },
  { title: "The Wise Man's Grandchild", query: "Kenja no Mago", status: C },
  { title: "Mushoku Tensei: Jobless Reincarnation", query: "Mushoku Tensei: Isekai Ittara Honki Dasu", aliases: ["Mushoku Tensei"], status: C, importNote: SEASON_NOTE },
  { title: "The Reincarnation of the Strongest Exorcist in Another World", query: "Saikyou Onmyouji no Isekai Tenseiki", status: C },
  { title: "The Aristocrat's Otherworldly Adventure: Serving Gods Who Go Too Far", query: "Tensei Kizoku no Isekai Boukenroku", status: C },
  { title: "Am I Actually the Strongest?", query: "Jitsu wa Ore, Saikyou deshita?", status: C },
  { title: "Solo Leveling", query: "Ore dake Level Up na Ken", aliases: ["Solo Leveling"], status: C, importNote: SEASON_NOTE },
  { title: "Shangri-La Frontier", query: "Shangri-La Frontier", status: C, importNote: SEASON_NOTE },
  { title: "Wistoria: Wand and Sword", query: "Tsue to Tsurugi no Wistoria", aliases: ["Wistoria"], status: C, importNote: SEASON_NOTE },
  { title: "The World's Finest Assassin Gets Reincarnated in Another World as an Aristocrat", query: "Sekai Saikou no Ansatsusha, Isekai Kizoku ni Tensei suru", status: C },
  { title: "Yona of the Dawn", query: "Akatsuki no Yona", status: C },
  { title: "Mission: Yozakura Family", query: "Yozakura-san Chi no Daisakusen", status: C },
  { title: "The Demon Sword Master of Excalibur Academy", query: "Seiken Gakuin no Makentsukai", status: C },
  { title: "Dandadan", query: "Dandadan", status: C, importNote: SEASON_NOTE },
  {
    title: "Jack-of-All-Trades, Party of None",
    query: "Yuusha Party wo Oidasareta Kiyoubinbou",
    aliases: ["Jack-of-All-Trades, Party of None"],
    status: C,
    score: 8,
    notes:
      "One of my closest matches to my ideal anime. Refreshing story and excellent pacing. Some flaws, but overall I enjoyed it considerably. I want another season.",
  },
  { title: "Helck", query: "Helck", status: C, notes: "Good overall." },
  { title: "The Wrong Way to Use Healing Magic", query: "Chiyu Mahou no Machigatta Tsukaikata", status: C, score: 6.5 },

  // Uncertain progress: keep it out of Completed until confirmed.
  {
    title: "86 - Eighty Six (Season 2)",
    query: "86: Eighty Six Part 2",
    aliases: ["86", "Eighty Six"],
    status: "NEEDS_CONFIRMATION",
    progress: 6,
    importNote:
      "Last saved progress: Season 2, Episode 6. Completion status is uncertain — confirm whether you finished it. Season 1 is not on your list yet; add it if you watched it.",
  },

  // Explicitly not watched / excluded. Kept so they are never recommended or counted.
  { title: "SPY x FAMILY", query: "SPY x FAMILY", status: "NOT_WATCHED" },
  { title: "Oresuki", query: "Ore wo Suki nano wa Omae dake ka yo", aliases: ["Oresuki"], status: "NOT_WATCHED" },
  { title: "My Tiny Senpai", query: "Uchi no Kaisha no Chiisai Senpai no Hanashi", status: "NOT_INTERESTED", notes: "Removed from consideration — do not want to watch." },
  { title: "High School DxD", query: "High School DxD", status: "NOT_WATCHED" },
  { title: "Inuyasha", query: "Inuyasha", status: "NOT_WATCHED" },
];

export const DEFAULT_PREFERENCES: Preferences = {
  referenceAnime: [
    "That Time I Got Reincarnated as a Slime",
    "Is It Wrong to Try to Pick Up Girls in a Dungeon?",
    "Seirei Gensouki: Spirit Chronicles",
    "Jack-of-All-Trades, Party of None (8/10 — close to my ideal)",
  ],
  likes: [
    "MC who starts weak and becomes extremely powerful",
    "Seeing the world react to the MC's growth",
    "Character development and a satisfying journey of growth",
    "Fantasy worlds with kingdoms, different races, guilds, adventures and deep world-building",
    "Isekai and progression fantasy",
    "Action as the main focus",
    "A good story with satisfying pacing",
    "High-quality animation, preferably 2020 or later",
    "Multiple seasons / longer stories that give characters time to develop",
  ],
  dislikes: ["Romance taking over the entire story", "Recommendations picked only because they are 'isekai' or 'fantasy'"],
  romance: "Some romance is welcome, but it must not take over the story.",
  preferredFromYear: 2020,
  prefersMultipleSeasons: true,
  notes: "",
};
