// The rest of AniList's public data: people, studios, schedule, reviews, stats.
import "server-only";
import { anilist, CARD, LIVE_TTL, type Character, type MediaCard, type Staff } from "./anilist";

export interface PageInfo { hasNextPage: boolean; currentPage: number }
export interface MediaExtra {
  hashtag: string | null;
  favourites: number | null;
  countryOfOrigin: string | null;
  rankings: { id: number; rank: number; type: string; context: string; allTime: boolean | null; year: number | null }[];
  stats: { scoreDistribution: { score: number; amount: number }[] | null; statusDistribution: { status: string; amount: number }[] | null };
  externalLinks: { id: number; site: string; url: string | null; type: string | null; language: string | null }[];
  streamingEpisodes: { title: string | null; url: string | null; site: string | null }[];
  studios: { edges: { isMain: boolean; node: { id: number; name: string } }[] };
  staff: { edges: { role: string | null; node: Pick<Staff, "id" | "name" | "image"> }[] };
  reviews: { nodes: { id: number; summary: string | null; score: number | null; rating: number | null; ratingAmount: number | null; siteUrl: string; user: { name: string } | null }[] };
}

export async function getExtras(id: number) {
  const q = `query ($id:Int) { Media(id:$id) {
    hashtag favourites countryOfOrigin
    rankings { id rank type context allTime year }
    stats { scoreDistribution { score amount } statusDistribution { status amount } }
    externalLinks { id site url type language }
    streamingEpisodes { title url site }
    studios { edges { isMain node { id name } } }
    staff(perPage:25, sort:[RELEVANCE, ID]) { edges { role node { id name { full native } image { large } } } }
    reviews(perPage:6, sort:RATING_DESC) { nodes { id summary score rating ratingAmount siteUrl user { name } } }
  } }`;
  return (await anilist<{ Media: MediaExtra }>(q, { id }, LIVE_TTL)).Media;
}

export async function getTags() {
  const d = await anilist<{ MediaTagCollection: { name: string; category: string; isAdult: boolean }[] }>(`{ MediaTagCollection { name category isAdult } }`, {}, 24 * 3600 * 1000);
  return d.MediaTagCollection.filter((t) => !t.isAdult).map(({ name, category }) => ({ name, category }));
}

export interface Airing { id: number; airingAt: number; episode: number; media: MediaCard & { isAdult: boolean } }
export async function getSchedule(from: number, to: number) {
  const q = `query ($from:Int,$to:Int,$page:Int) { Page(page:$page, perPage:50) { pageInfo { hasNextPage currentPage }
    airingSchedules(airingAt_greater:$from, airingAt_lesser:$to, sort:TIME) { id airingAt episode media { isAdult ${CARD} } } } }`;
  const out: Airing[] = [];
  for (let page = 1; page <= 4; page++) {
    const { Page } = await anilist<{ Page: { pageInfo: PageInfo; airingSchedules: Airing[] } }>(q, { from: from - 1, to, page }, LIVE_TTL);
    out.push(...Page.airingSchedules);
    if (!Page.pageInfo.hasNextPage) break;
  }
  return out.filter((a) => a.media && !a.media.isAdult);
}

export type PeopleKind = "characters" | "staff" | "studios";
export interface PersonCard { id: number; favourites: number | null; name: string | { full: string | null; native: string | null }; image?: { large: string | null } }
export async function searchPeople(kind: PeopleKind, search: string | undefined, page: number) {
  const enumName = { characters: "CharacterSort", staff: "StaffSort", studios: "StudioSort" }[kind];
  const fields = kind === "studios" ? "id name favourites" : "id name { full native } image { large } favourites";
  const q = `query ($page:Int,$search:String,$sort:[${enumName}]) { Page(page:$page, perPage:30) { pageInfo { hasNextPage currentPage } items: ${kind}(search:$search, sort:$sort) { ${fields} } } }`;
  return (await anilist<{ Page: { pageInfo: PageInfo; items: PersonCard[] } }>(q, { page, sort: [search ? "SEARCH_MATCH" : "FAVOURITES_DESC"], ...(search ? { search } : {}) }, LIVE_TTL)).Page;
}

type Birth = { year: number | null; month: number | null; day: number | null };
export interface CharacterInfo extends Character { favourites: number | null; media: { pageInfo: PageInfo; edges: { characterRole: string | null; node: MediaCard; voiceActors: Staff[] }[] } }
export interface StaffInfo {
  name: { full: string | null; native: string | null }; image: { large: string | null }; description: string | null; languageV2: string | null;
  primaryOccupations: string[] | null; gender: string | null; age: number | null; homeTown: string | null; yearsActive: number[] | null; dateOfBirth: Birth; favourites: number | null; siteUrl: string;
  characterMedia: { pageInfo: PageInfo; edges: { characterRole: string | null; node: MediaCard; characters: ({ id: number; name: { full: string | null }; image: { large: string | null } } | null)[] }[] };
  staffMedia: { pageInfo: PageInfo; edges: { staffRole: string | null; node: MediaCard }[] };
}
export interface StudioInfo { name: string; favourites: number | null; siteUrl: string; media: { pageInfo: PageInfo; nodes: MediaCard[] } }

const PI = "pageInfo { hasNextPage currentPage }";
const BIO = "image { large } description(asHtml:false) gender age dateOfBirth { year month day } favourites siteUrl";
const INFO: Record<string, string> = {
  character: `query ($id:Int,$page:Int) { item: Character(id:$id) { id name { full native alternative alternativeSpoiler } bloodType ${BIO}
    media(page:$page, perPage:24, sort:POPULARITY_DESC) { ${PI} edges { characterRole node { ${CARD} } voiceActors { id name { full native } image { large } languageV2 siteUrl } } } } }`,
  staff: `query ($id:Int,$page:Int) { item: Staff(id:$id) { name { full native } languageV2 primaryOccupations homeTown yearsActive ${BIO}
    characterMedia(page:$page, perPage:24, sort:POPULARITY_DESC) { ${PI} edges { characterRole node { ${CARD} } characters { id name { full } image { large } } } }
    staffMedia(page:$page, perPage:24, sort:POPULARITY_DESC) { ${PI} edges { staffRole node { ${CARD} } } } } }`,
  studio: `query ($id:Int,$page:Int) { item: Studio(id:$id) { name favourites siteUrl media(page:$page, perPage:30, sort:START_DATE_DESC, isMain:true) { ${PI} nodes { ${CARD} } } } }`,
};
export const isInfoKind = (k: string) => Object.hasOwn(INFO, k);
export async function getInfo(kind: string, id: number, page: number) {
  return (await anilist<{ item: unknown }>(INFO[kind], { id, page }, LIVE_TTL)).item;
}
