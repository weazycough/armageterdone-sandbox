// episode-video-match.ts — pair site episodes with full YouTube uploads.
// Used by the audit and by the daily updater. Clips, Shorts and the clip
// channel are never chosen. Existing mappings are left alone except when a
// caller asks to replace a known clip.

import { fold } from "./search.ts";
import { showOf, type ShowSlug } from "./shows.ts";
import {
  daysApart,
  parseShowAndNumber,
  titleSimilarity,
  titleTokens,
  type YoutubeSource,
} from "./episode-videos.ts";

export interface AuditEpisode {
  slug: string;
  title: string;
  published: string;
  audioUrl?: string;
  duration?: string;
}

export interface AuditVideo {
  id: string;
  title: string;
  description?: string;
  published: string;
  durationSeconds: number | null;
  url?: string;
  channel: YoutubeSource | "tube-clips" | "flts-resurrection";
}

export interface ProposedMatch {
  slug: string;
  youtubeId: string;
  youtubeSource: YoutubeSource;
  method: string;
  confidence: "confident" | "ambiguous";
  reason: string;
  episodeTitle: string;
  videoTitle: string;
  days: number | null;
  durationSeconds: number | null;
}

const CLIP_CHANNEL = "tube-clips";

export function isClipLike(video: AuditVideo): boolean {
  if (video.channel === CLIP_CHANNEL) return true;
  const title = video.title || "";
  if (video.url && /(?:youtube\.com|youtu\.be)\/shorts(?:\/|$)/i.test(video.url)) return true;
  if (/#shorts?\b|\bshorts\b/i.test(title)) return true;
  if (/\b(clip|trailer|teaser)\b/i.test(title) && (video.durationSeconds ?? 0) < 20 * 60) return true;
  if (video.durationSeconds !== null && video.durationSeconds > 0 && video.durationSeconds <= 90) return true;
  return false;
}

function officialSource(channel: AuditVideo["channel"]): YoutubeSource | null {
  if (channel === "ccnt" || channel === "ccr" || channel === "flts") return channel;
  return null;
}

function sourcePreference(channel: AuditVideo["channel"], show: ShowSlug | null): number {
  if (show === "radio" && channel === "ccr") return 0;
  if (show !== "radio" && channel === "ccnt") return 0;
  if (channel === "ccnt" || channel === "ccr") return 1;
  if (channel === "flts") return 2;
  return 3;
}

function numbersIn(text: string): { show: ShowSlug | null; number: number }[] {
  const out: { show: ShowSlug | null; number: number }[] = [];
  const patterns: { show: ShowSlug | null; re: RegExp }[] = [
    { show: "news-talk", re: /(?:canary cry news talk|ccnt|news talk)\s*(?:ep(?:isode)?\.?)?\s*#?\s*(\d{1,4})(?!\.\d)/gi },
    { show: "radio", re: /(?:canary cry radio|ccr)\s*(?:ep(?:isode)?\.?)?\s*#?\s*(\d{1,4})(?!\.\d)/gi },
    { show: null, re: /#(\d{2,4})\b/g },
    { show: "news-talk", re: /(?:^|[^0-9])(\d{1,4})\s*CCNT\b/gi },
    { show: "radio", re: /(?:^|[^0-9])(\d{1,4})\s*CCR\b/gi },
    { show: "news-talk", re: /(?:^|[_-])(\d{1,4})CCNT(?:[_-]|$)/gi },
  ];
  for (const { show, re } of patterns) {
    for (const m of text.matchAll(re)) {
      const n = Number(m[1]);
      if (Number.isInteger(n) && n >= 1 && n <= 2000 && !(n >= 2016 && n <= 2031)) out.push({ show, number: n });
    }
  }
  return out;
}

function descriptionHeadline(description: string): string {
  return (description || "").split(/\r?\n/).map((l) => l.trim()).find((l) => l !== "") ?? "";
}

function slugMentioned(description: string, slug: string): boolean {
  if (!slug || slug.length < 8) return false;
  return (description || "").toLowerCase().includes(slug.toLowerCase());
}

function audioSeconds(duration: string | undefined): number | null {
  if (!duration) return null;
  const parts = duration.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((a, n) => a * 60 + n, 0);
}

interface Scored {
  video: AuditVideo;
  method: string;
  confidence: "confident" | "ambiguous";
  reason: string;
  days: number | null;
  rank: number[];
}

/** RSS usually omits duration; an unknown duration must not count as a short video. */
function reachesDuration(video: AuditVideo, seconds: number): boolean {
  return video.durationSeconds === null || video.durationSeconds >= seconds;
}

function scorePair(ep: AuditEpisode, video: AuditVideo): Scored | null {
  if (isClipLike(video)) return null;
  if (officialSource(video.channel) === null) return null;
  const show = showOf({ title: ep.title, audioUrl: ep.audioUrl ?? "" }) ?? parseShowAndNumber(ep.title, { audioUrl: ep.audioUrl }).show;
  const epNum = parseShowAndNumber(ep.title, { audioUrl: ep.audioUrl }).number;
  const days = daysApart(ep.published, video.published);
  const epTokens = titleTokens(ep.title);
  const titleSim = titleSimilarity(epTokens, titleTokens(video.title));
  const head = descriptionHeadline(video.description || "");
  const headSim = titleSimilarity(epTokens, titleTokens(head));
  const descNums = numbersIn(`${video.title}\n${(video.description || "").slice(0, 400)}`);
  const linked = slugMentioned(video.description || "", ep.slug);
  const desc = video.description || "";
  const saysEpisode = /another episode of canary cry|audio from an episode of canary cry|episode of canary cry news talk|this is audio from an episode/i.test(desc);
  const saysImpromptu = /impromptu live stream/i.test(desc);
  const guestHit = epTokens.filter((t) => t.length >= 5).filter((t) => fold(desc).includes(t)).length;
  const numberHit = epNum !== null && descNums.some((n) => n.number === epNum && (n.show === null || show === null || n.show === show || show === "clubhouse"));
  const conflictingNumber = epNum !== null && descNums.length > 0 && !descNums.some((n) => n.number === epNum) && descNums.some((n) => n.show === show || n.show === null);

  const strongTitle = titleSim.overlap >= 0.75 && titleSim.intersection >= 2;
  const exactish = titleSim.overlap >= 0.9 && titleSim.intersection >= 2;
  const headMatch = headSim.overlap >= 0.8 && headSim.intersection >= 2;
  const near = days !== null && days <= 5;
  const week = days !== null && days <= 12;

  let method = "";
  let confidence: "confident" | "ambiguous" = "confident";
  let reason = "";

  if (linked && saysEpisode && !saysImpromptu && reachesDuration(video, 20 * 60)) {
    method = "description-link";
    reason = "video description links this episode and says it is the episode audio";
  } else if (saysEpisode && days !== null && days <= 2 && reachesDuration(video, 20 * 60) && (video.durationSeconds === null || video.durationSeconds <= 50 * 60)) {
    method = "description-episode";
    reason = "description says this is a Canary Cry News Talk episode and the date matches";
  } else if (numberHit && (near || strongTitle || headMatch) && !conflictingNumber) {
    method = "number";
    reason = "episode number agrees";
  } else if (numberHit && week && titleSim.overlap >= 0.45) {
    method = "number";
    reason = "episode number agrees and titles overlap";
  } else if ((exactish || headMatch) && week) {
    method = "title-date";
    reason = headMatch && !exactish ? "description headline matches the episode title" : "titles match and dates are close";
  } else if (strongTitle && week) {
    method = "title-date";
    reason = "titles are similar and dates are within about a week";
  } else if (guestHit >= 2 && days !== null && days <= 3 && reachesDuration(video, 30 * 60) && /episode of canary cry radio/i.test(desc)) {
    method = "guest-description";
    reason = "description names the guest and says it is the radio episode";
  } else if (strongTitle && near) {
    method = "title-date";
    reason = "titles are similar and dates are close";
  } else if ((exactish || headMatch) && days !== null && days <= 21 && reachesDuration(video, 20 * 60)) {
    method = "title-date";
    confidence = "ambiguous";
    reason = "titles match but the upload is more than 12 days from the episode";
  } else {
    return null;
  }

  if (conflictingNumber && method !== "description-link" && !exactish && !headMatch) return null;

  const duration = video.durationSeconds ?? 0;
  if (duration > 0 && duration < 15 * 60 && method !== "description-link" && method !== "description-episode") return null;
  const audio = audioSeconds(ep.duration);
  if (audio && duration > 0 && duration < audio * 0.25 && duration < 20 * 60) return null;

  const pref = sourcePreference(video.channel, show);
  return {
    video,
    method,
    confidence,
    reason,
    days,
    rank: [confidence === "confident" ? 0 : 1, pref, -(duration), days ?? 99],
  };
}

function better(a: Scored, b: Scored): number {
  for (let i = 0; i < a.rank.length; i++) {
    const d = a.rank[i]! - b.rank[i]!;
    if (d !== 0) return d;
  }
  return a.video.id.localeCompare(b.video.id);
}

export function proposeEpisodeMatches(
  episodes: readonly AuditEpisode[],
  videos: readonly AuditVideo[],
  existing: ReadonlyMap<string, string>,
): { matches: ProposedMatch[]; ambiguous: ProposedMatch[] } {
  const usedVideos = new Set(existing.values());
  const open = episodes.filter((e) => !existing.has(e.slug));
  const proposals: { ep: AuditEpisode; scored: Scored[] }[] = [];
  for (const ep of open) {
    const scored = videos.map((v) => scorePair(ep, v)).filter((s): s is Scored => s !== null && !usedVideos.has(s.video.id));
    scored.sort(better);
    if (scored.length) proposals.push({ ep, scored });
  }

  const claimed = new Set<string>();
  const matches: ProposedMatch[] = [];
  const ambiguous: ProposedMatch[] = [];

  const ordered = [...proposals].sort((a, b) => better(a.scored[0]!, b.scored[0]!));
  for (const proposal of ordered) {
    const available = proposal.scored.filter((s) => !claimed.has(s.video.id) && !usedVideos.has(s.video.id));
    if (!available.length) continue;
    const best = available[0]!;
    const rival = available.find((s) => s.video.id !== best.video.id && s.video.title !== best.video.title && Math.abs((s.video.durationSeconds ?? 0) - (best.video.durationSeconds ?? 0)) > 120 && s.confidence === "confident");
    const row: ProposedMatch = {
      slug: proposal.ep.slug,
      youtubeId: best.video.id,
      youtubeSource: officialSource(best.video.channel) ?? "ccnt",
      method: best.method,
      confidence: best.confidence,
      reason: best.reason,
      episodeTitle: proposal.ep.title,
      videoTitle: best.video.title,
      days: best.days,
      durationSeconds: best.video.durationSeconds,
    };
    if (rival && best.confidence === "confident" && (rival.video.durationSeconds ?? 0) > (best.video.durationSeconds ?? 0) * 1.4) {
      row.confidence = "ambiguous";
      row.reason = `longer alternate ${rival.video.id} ${rival.video.title}`;
      ambiguous.push(row);
      continue;
    }
    if (best.confidence === "ambiguous") {
      ambiguous.push(row);
      continue;
    }
    claimed.add(best.video.id);
    matches.push(row);
  }
  matches.sort((a, b) => a.slug.localeCompare(b.slug));
  ambiguous.sort((a, b) => a.slug.localeCompare(b.slug));
  return { matches, ambiguous };
}

export function foldTitle(title: string): string {
  return fold(title);
}
