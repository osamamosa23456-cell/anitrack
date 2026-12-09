# AniTrack

A personal anime tracker with AniList-level tracking and discovery, plus a Claude-powered assistant that knows your list and taste.

- **Next.js 15 (App Router) + TypeScript + Tailwind CSS**
- **Supabase** for authentication and the Postgres database (Row Level Security on every personal table)
- **AniList GraphQL API** for anime metadata and artwork (read-only, cached, rate-limit aware)
- **Anthropic Claude API** for Ask AI. The key stays on the server.

---

## What's inside

| Section | What it does |
|---|---|
| **Home** | Greeting, quick stats, currently watching with **+1** buttons, items needing attention, taste-match picks, recently completed, trending, upcoming, recently added, quick Ask AI box |
| **My Anime** | Status tabs (Watching / Completed / Planning / On Hold / Dropped / Needs Confirmation / Not Watching), title filter, genre and year filters, favourites, 8 sort orders, list or grid view, full entry editor |
| **Discover** | Search by English, romaji or alternative titles. Filter by genre, year, season, format and airing status. Shelves for trending, airing, upcoming, recently released, popular and highest rated |
| **Anime page** | Banner, cover, alternative titles, synopsis, studio, episodes, next-episode countdown, tags (spoiler tags hidden), related seasons, similar anime, your entry |
| **For You** | Taste-match engine scored against *your* list, with reasons and cautions, plus "continue franchises" |
| **Seasonal** | Any season and year, filtered by format and sortable, with airing countdowns |
| **Statistics** | Totals, episodes, estimated watch time, mean score, genres, status breakdown, release years, score distribution, monthly activity, completions by year, top rated. Every figure is computed from your saved data |
| **Ask AI** | Streaming chat with history sidebar, suggested questions, stop/clear/delete, Markdown, source links, and **real database updates** through tool use |
| **Profile & Settings** | Display name, dark/light theme, title language, spoiler level, editable taste profile, JSON export |

### Tracking rules
- Score out of 10 in 0.5 steps (so 6.5 works).
- **+1** on a Planning or Needs Confirmation entry moves it to Watching and records the start date.
- Reaching the final episode marks a title **Completed**, but **only** when AniList says it has finished airing and its episode count is known. Airing titles and titles with unknown counts are never auto-completed.
- Progress can't exceed the known episode count.

### Ask AI safety
- The assistant gets your taste profile, a live snapshot of your list and your spoiler setting with every message. It must check your list before recommending, and it never recommends anything you've completed, are watching, have planned or have excluded.
- It verifies titles with AniList tools and is told never to invent titles, dates, studios or scores.
- Web search (Claude's server-side tool) is used for release-date questions, and citations are shown as links.
- **Writes are real.** Unambiguous updates such as "I watched 2 more episodes of X" or "mark Solo Leveling completed" are applied straight to the database. Anything riskier shows a **Confirm / Cancel card** and changes nothing until you click: removing an entry, overwriting an existing score, notes or review, lowering progress, or moving a Completed title elsewhere. Ambiguous titles prompt a question first.

### Your imported history
On first sign-in AniTrack imports the history from the brief and then matches each title to AniList in small batches, with a progress banner.
- 28 titles are imported as **Completed**. A Completed entry's episode count is filled from AniList.
- Only two ratings are stored: **Jack-of-All-Trades, Party of None 8/10** (with your notes) and **The Wrong Way to Use Healing Magic 6.5/10**. Your notes on Helck and The Water Magician are kept too. No other ratings are invented.
- **86 – Eighty Six** is imported as Season 2 at episode 6 with status **Needs Confirmation**.
- **SPY x FAMILY, Oresuki, High School DxD, Inuyasha** are stored as **Not Watched**. **My Tiny Senpai** is stored as **Not Interested**. They aren't counted as watched and are never recommended.
- Multi-season shows are matched to their **first season**. Each such entry has a note telling you to add later seasons from the anime's page if you watched them. Uncertain matches are flagged under **Needs your attention** on Home and can be fixed with **Change AniList match**.

The list lives in `src/lib/seed-data.ts`. Your default taste profile is there too, and you can edit it in Settings.

---

## Setup (about 10 minutes)

### 1. Prerequisites
- Node.js 20 or newer
- A free [Supabase](https://supabase.com) project
- An [Anthropic API key](https://console.anthropic.com/settings/keys). It's needed only for Ask AI; the rest of the app works without it.

### 2. Install
```bash
npm install
cp .env.example .env.local
```

### 3. Create the database
In Supabase, go to **SQL Editor → New query**, paste the whole of `supabase/schema.sql` and click **Run**. It creates the tables, triggers and Row Level Security policies, and it's safe to run again.

### 4. Configure environment variables (`.env.local`)
| Variable | Where to find it | Required |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → `anon` public key | Yes |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys | For Ask AI |
| `ANTHROPIC_MODEL` | Optional; defaults to `claude-sonnet-5-5` | No |
| `ANTHROPIC_WEB_SEARCH` | `on` (default) or `off`. Web search must be enabled for your org in the Anthropic Console | No |

Never put the Anthropic key in a `NEXT_PUBLIC_` variable. Only server code reads it.

### 5. Auth settings in Supabase
**Authentication → URL Configuration**:
- **Site URL**: `http://localhost:3000` (your deployed URL later)
- **Redirect URLs**: add `http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback`

If you only want your own account, create it first. Then turn off **Allow new users to sign up** under **Authentication → Sign In / Providers**. You can also turn off **Confirm email** to sign in straight away.

### 6. Run
```bash
npm run dev
```
Open http://localhost:3000, create your account and sign in. The history import starts automatically.

---

## Deploying (Vercel)
1. Push the project to a GitHub repository.
2. In Vercel, choose **Add New → Project**, import the repo, and keep the framework preset **Next.js**.
3. Add the same environment variables under **Settings → Environment Variables**.
4. Deploy, then add `https://YOUR-APP.vercel.app/auth/callback` to Supabase's Redirect URLs and set the Site URL.

Ask AI streams responses and may take several tool calls. The chat route sets `maxDuration = 120`; if your plan's function limit is lower, Vercel uses the lower limit.

Any Node host works: run `npm run build && npm start`.

---

## Development
```bash
npm run typecheck   # TypeScript
npm test            # unit tests: tracking rules, title matching, seed history, statistics
npm run build       # production build
```

### Project layout
```
supabase/schema.sql           database schema + RLS
src/lib/brand.ts              app name / logo letters / assistant name  ← rebrand here
src/app/globals.css           theme colours (--accent etc.)            ← change the red here
src/lib/seed-data.ts          your imported history + default taste profile
src/lib/tracker-rules.ts      progress / auto-complete / confirmation rules (pure)
src/lib/tracker.ts            database operations for list entries
src/lib/anilist.ts            AniList GraphQL client with caching + 429 handling
src/lib/recommend.ts          taste-match engine
src/lib/stats.ts              statistics (pure)
src/lib/ai/                   Claude client, system prompt, tools
src/app/api/                  route handlers (tracker, import, anilist, ai, stats…)
src/app/(app)/                pages
src/components/               shell, cards, editor, UI primitives
```

### Data sources and limits
- AniList's public API is used within its terms: no scraping, cached responses, and backing off on HTTP 429. AniList's rate limit is roughly 30–90 requests per minute, so the first import matches titles in small batches.
- When AniList has no value (score, studio, episodes), the UI says it's unavailable instead of guessing.
- Monthly activity starts recording from your first update in the app. Imported history has no dates, so it doesn't appear in activity charts; add start or completion dates in an entry to include it.
