// episode-rumble-match.ts — pair site episodes with official Rumble uploads.
// Uses titles, dates, and (when titles differ) show-note text plus duration.
// Ambiguous pairs are left unmapped.

import { daysApart, titleSimilarity, titleTokens } from "./episode-videos.ts";
import { fold } from "./search.ts";

export interface RumbleCatalogVideo {
  id: string;
  url: string;
  title: string;
  date: string;
  duration?: number | null;
}

export interface RumbleMatchEpisode {
  slug: string;
  title: string;
  published: string;
  duration?: string;
  notesHtml?: string;
}

export interface RumbleMatch {
  slug: string;
  rumbleUrl: string;
  videoId: string;
  method: "notes" | "title-date" | "notes-topic";
}

export interface RumbleAmbiguity {
  slug: string;
  title: string;
  reason: string;
  candidates: { id: string; title: string; date: string }[];
}

const EXACT_DATE_WINDOW = 8;
const DELAYED_EXACT_WINDOW = 14;
const NEAR_DATE_WINDOW = 4;
const NOTES_DATE_WINDOW = 4;

export function parseDurationSeconds(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const parts = value.trim().split(":").map((part) => Number(part));
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

export function rumbleIdFromUrl(url: string): string | null {
  const match = /rumble\.com\/(v[0-9a-z]+)/i.exec(url);
  return match?.[1]?.toLowerCase() ?? null;
}

export function extractRumbleVideosFromHtml(html: string): RumbleCatalogVideo[] {
  const out: RumbleCatalogVideo[] = [];
  const seen = new Set<string>();
  const scripts = html.matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi);
  for (const script of scripts) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(script[1] ?? "");
    } catch {
      continue;
    }
    const stack: unknown[] = [parsed];
    while (stack.length > 0) {
      const node = stack.pop();
      if (Array.isArray(node)) {
        stack.push(...node);
        continue;
      }
      if (node === null || typeof node !== "object") continue;
      const rec = node as Record<string, unknown>;
      if (rec.object_type === "video" && typeof rec.permalink_id === "string") {
        const id = rec.permalink_id.toLowerCase();
        const url = typeof rec.url === "string" ? rec.url : "";
        const title = typeof rec.title === "string" ? rec.title : "";
        const date = typeof rec.upload_date === "string" ? rec.upload_date : "";
        if (id !== "" && url.startsWith("https://rumble.com/") && title !== "" && date !== "" && !seen.has(id)) {
          seen.add(id);
          out.push({
            id,
            url,
            title,
            date,
            duration: typeof rec.duration === "number" ? rec.duration : null,
          });
        }
        continue;
      }
      stack.push(...Object.values(rec));
    }
  }
  return out;
}

function coreTitle(value: string): string {
  return fold(value.replace(/['’]/g, ""))
    .replace(/\b(canary cry|clubhouse|news talk|flyby|fly by|ccnt|ccr|live)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isClipOrBad(title: string): boolean {
  const low = title.toLowerCase();
  return /\bbad version\b/.test(low) || /\(clip\b/.test(low) || /^clip\b/.test(low);
}

function exactTitle(episodeTitle: string, videoTitle: string): boolean {
  const left = coreTitle(episodeTitle);
  const right = coreTitle(videoTitle);
  if (left === "" || right === "") return false;
  if (left === right) return true;
  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  return shorter.length >= 18 && longer.includes(shorter);
}

function nearTitle(episodeTitle: string, videoTitle: string): boolean {
  const sim = titleSimilarity(titleTokens(episodeTitle), titleTokens(videoTitle));
  if (sim.intersection < 3) return false;
  if (sim.overlap >= 0.85 && (sim.contained || sim.jaccard >= 0.6)) return true;
  return false;
}

function calendarDays(a: string, b: string): number | null {
  const da = Date.parse(a.includes("T") ? a : a + "T12:00:00.000Z");
  const db = Date.parse(b.includes("T") ? b : b + "T12:00:00.000Z");
  if (!Number.isFinite(da) || !Number.isFinite(db)) return daysApart(a, b);
  const start = (ms: number): number => {
    const d = new Date(ms);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  };
  return Math.round(Math.abs(start(da) - start(db)) / 86_400_000);
}

function durationClose(episode: RumbleMatchEpisode, video: RumbleCatalogVideo, limit: number): boolean {
  const ep = parseDurationSeconds(episode.duration);
  if (ep === null || video.duration === null || video.duration === undefined) return false;
  return Math.abs(video.duration - ep) <= limit;
}

function notesText(episode: RumbleMatchEpisode): string {
  return fold((episode.notesHtml ?? "").replace(/<[^>]+>/g, " "));
}

function notesRumbleLinks(episode: RumbleMatchEpisode): { id: string; url: string }[] {
  const html = episode.notesHtml ?? "";
  const links: { id: string; url: string }[] = [];
  for (const match of html.matchAll(/https?:\/\/(?:www\.)?rumble\.com\/(v[0-9a-z]+)[^"'<\s]*/gi)) {
    const id = match[1]?.toLowerCase();
    const url = match[0].replace(/&amp;/g, "&");
    if (id === undefined) continue;
    if (!links.some((link) => link.id === id)) links.push({ id, url });
  }
  return links;
}

function topicFromNotes(episode: RumbleMatchEpisode, video: RumbleCatalogVideo, days: number): boolean {
  if (days > NOTES_DATE_WINDOW) return false;
  if (!durationClose(episode, video, 180)) return false;
  const notes = notesText(episode);
  if (notes === "") return false;
  const tokens = titleTokens(video.title).filter((token) => token.length >= 4);
  if (tokens.length < 3) return false;
  const hits = tokens.filter((token) => notes.includes(token));
  return hits.length >= 3 && hits.length / tokens.length >= 0.6;
}

function sameRecording(a: RumbleCatalogVideo, b: RumbleCatalogVideo): boolean {
  if (coreTitle(a.title) !== coreTitle(b.title)) return false;
  const days = calendarDays(a.date, b.date);
  if (days === null || days > 1) return false;
  if (a.duration == null || b.duration == null) return true;
  return Math.abs(a.duration - b.duration) <= 30;
}

interface Cand {
  episode: RumbleMatchEpisode;
  video: RumbleCatalogVideo;
  method: RumbleMatch["method"];
  days: number;
  rank: number;
}

export function proposeRumbleMatches(
  episodes: RumbleMatchEpisode[],
  videos: RumbleCatalogVideo[],
  existing: { slug: string; rumbleUrl: string }[],
): { matches: RumbleMatch[]; ambiguous: RumbleAmbiguity[] } {
  const mappedSlugs = new Set(existing.map((item) => item.slug));
  const mappedIds = new Set(existing.map((item) => rumbleIdFromUrl(item.rumbleUrl)).filter((id): id is string => id !== null));
  const open = episodes.filter((episode) => !mappedSlugs.has(episode.slug));
  const free = videos.filter((video) => !mappedIds.has(video.id) && !isClipOrBad(video.title));
  const byId = new Map(videos.map((video) => [video.id, video]));

  const cands: Cand[] = [];

  for (const episode of open) {
    for (const link of notesRumbleLinks(episode)) {
      if (mappedIds.has(link.id)) continue;
      const video = byId.get(link.id);
      const fromSlug = link.url.replace(/^https?:\/\/(?:www\.)?rumble\.com\/v[0-9a-z]+-?/i, "").replace(/\.html.*$/i, "").replace(/-/g, " ");
      const titleOk = video
        ? exactTitle(episode.title, video.title) || nearTitle(episode.title, video.title)
        : exactTitle(episode.title, fromSlug) || nearTitle(episode.title, fromSlug);
      const epTokens = titleTokens(episode.title);
      const slugWords = fold(fromSlug + " " + (video?.title ?? ""));
      const hits = epTokens.filter((token) => slugWords.includes(token));
      const slugOk = epTokens.length >= 3 && hits.length / epTokens.length >= 0.7;
      if (!titleOk && !slugOk) continue;
      cands.push({
        episode,
        video: video ?? { id: link.id, url: link.url, title: fromSlug, date: episode.published },
        method: "notes",
        days: 0,
        rank: 0,
      });
    }

    for (const video of free) {
      const days = calendarDays(episode.published, video.date);
      if (days === null) continue;
      const exact = exactTitle(episode.title, video.title);
      if (exact && days <= EXACT_DATE_WINDOW) {
        cands.push({ episode, video, method: "title-date", days, rank: 1 });
        continue;
      }
      if (exact && days <= DELAYED_EXACT_WINDOW && durationClose(episode, video, 120)) {
        cands.push({ episode, video, method: "title-date", days, rank: 1 });
        continue;
      }
      if (nearTitle(episode.title, video.title) && days <= NEAR_DATE_WINDOW) {
        cands.push({ episode, video, method: "title-date", days, rank: 2 });
        continue;
      }
      if (topicFromNotes(episode, video, days)) {
        cands.push({ episode, video, method: "notes-topic", days, rank: 3 });
      }
    }
  }

  const byEpisode = new Map<string, Cand[]>();
  for (const cand of cands) {
    const list = byEpisode.get(cand.episode.slug) ?? [];
    if (!list.some((item) => item.video.id === cand.video.id)) list.push(cand);
    byEpisode.set(cand.episode.slug, list);
  }

  const chosen: Cand[] = [];
  const ambiguous: RumbleAmbiguity[] = [];

  for (const episode of open) {
    const list = byEpisode.get(episode.slug) ?? [];
    if (list.length === 0) continue;
    list.sort((a, b) => a.rank - b.rank || a.days - b.days || a.video.id.localeCompare(b.video.id));
    const best = list[0]!;
    const rivals = list.filter((item) => item.video.id !== best.video.id && !sameRecording(item.video, best.video));
    const closeRival = rivals.find((item) => item.rank === best.rank && item.days <= best.days + 1);
    if (closeRival !== undefined) {
      ambiguous.push({
        slug: episode.slug,
        title: episode.title,
        reason: "more than one Rumble video fits",
        candidates: list.map((item) => ({ id: item.video.id, title: item.video.title, date: item.video.date.slice(0, 10) })),
      });
      continue;
    }
    chosen.push(best);
  }

  const byVideo = new Map<string, Cand[]>();
  for (const cand of chosen) {
    const list = byVideo.get(cand.video.id) ?? [];
    list.push(cand);
    byVideo.set(cand.video.id, list);
  }

  const matches: RumbleMatch[] = [];
  const dropped = new Set<string>();
  for (const group of byVideo.values()) {
    if (group.length === 1) continue;
    group.sort((a, b) => a.rank - b.rank || a.days - b.days);
    const best = group[0]!;
    const rival = group[1]!;
    if (rival.rank === best.rank && rival.days <= best.days + 1) {
      for (const cand of group) {
        dropped.add(cand.episode.slug);
        ambiguous.push({
          slug: cand.episode.slug,
          title: cand.episode.title,
          reason: "Rumble video fits more than one episode",
          candidates: [{ id: cand.video.id, title: cand.video.title, date: cand.video.date.slice(0, 10) }],
        });
      }
    } else {
      for (const cand of group.slice(1)) dropped.add(cand.episode.slug);
    }
  }

  for (const cand of chosen) {
    if (dropped.has(cand.episode.slug)) continue;
    matches.push({
      slug: cand.episode.slug,
      rumbleUrl: cand.video.url,
      videoId: cand.video.id,
      method: cand.method,
    });
  }
  matches.sort((a, b) => a.slug.localeCompare(b.slug));
  return { matches, ambiguous };
}
