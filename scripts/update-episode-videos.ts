// update-episode-videos.ts — append new official YouTube matches.
// When YOUTUBE_API_KEY is set, read each channel's uploads playlist through
// the YouTube Data API. Otherwise, or if the API fails, use the public RSS
// feeds. RSS requests retry on 503 and similar temporary errors. Fails soft
// so CI and local builds still succeed.
//
//   node scripts/update-episode-videos.ts
//
// Called from scripts/prepare-content.ts after the episode list is written.

import { readFile, writeFile } from "node:fs/promises";
import { XMLParser } from "fast-xml-parser";
import { episodeListSchema } from "../app/lib/feed.ts";
import {
  type EpisodeVideoItem,
  type EpisodeVideos,
  type VideoCandidate,
  type YoutubeSource,
  YOUTUBE_RSS_URL,
  episodeVideosSchema,
  mergeVideoItems,
} from "../app/lib/episode-videos.ts";
import { proposeEpisodeMatches, type AuditVideo } from "../app/lib/episode-video-match.ts";
import { EPISODE_VIDEOS, EPISODES_JSON } from "../app/lib/paths.ts";

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "#text" in value && typeof value["#text"] === "string") {
    return value["#text"];
  }
  return "";
}

const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);

async function loadRss(url: string): Promise<string> {
  let last = "unknown error";
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "canarycry-site-build" },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) return res.text();
      last = `HTTP ${String(res.status)}`;
      if (!RETRY_STATUS.has(res.status)) break;
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
  throw new Error(last);
}

function isoDurationSeconds(value: string | undefined): number | null {
  if (!value) return null;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!m) return null;
  return Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

async function apiGet(path: string, params: Record<string, string>, key: string): Promise<unknown> {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", key);
  let last = "unknown error";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (res.ok) return res.json();
    last = `HTTP ${String(res.status)}`;
    if (!RETRY_STATUS.has(res.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
  throw new Error(last);
}

async function loadApiUploads(key: string): Promise<AuditVideo[]> {
  const out: AuditVideo[] = [];
  for (const channel of ["ccnt", "ccr", "flts"] as const) {
    const channelId = channel === "ccnt" ? "UCLJluiuXTB7iRhdp95iUIbA" : channel === "ccr" ? "UCuxgIViDUSfJ9_C9ruJFhOA" : "UCJ5PQfYe6er4rrt4LLu7EKg";
    const uploads = `UU${channelId.slice(2)}`;
    const items: { id: string; title: string; description: string; published: string }[] = [];
    let pageToken = "";
    do {
      const data = (await apiGet("playlistItems", {
        part: "snippet,contentDetails",
        playlistId: uploads,
        maxResults: "50",
        ...(pageToken ? { pageToken } : {}),
      }, key)) as { nextPageToken?: string; items?: { snippet?: { title?: string; description?: string; publishedAt?: string }; contentDetails?: { videoId?: string; videoPublishedAt?: string } }[] };
      for (const item of data.items ?? []) {
        const id = item.contentDetails?.videoId ?? "";
        const title = item.snippet?.title ?? "";
        if (!id || !title) continue;
        items.push({
          id,
          title,
          description: item.snippet?.description ?? "",
          published: item.contentDetails?.videoPublishedAt || item.snippet?.publishedAt || "",
        });
      }
      pageToken = data.nextPageToken ?? "";
    } while (pageToken);
    const durations = new Map<string, number | null>();
    for (let i = 0; i < items.length; i += 50) {
      const batch = items.slice(i, i + 50).map((item) => item.id);
      const data = (await apiGet("videos", { part: "contentDetails", id: batch.join(",") }, key)) as {
        items?: { id?: string; contentDetails?: { duration?: string } }[];
      };
      for (const item of data.items ?? []) {
        if (item.id) durations.set(item.id, isoDurationSeconds(item.contentDetails?.duration));
      }
    }
    for (const item of items) {
      out.push({ ...item, durationSeconds: durations.get(item.id) ?? null, channel });
    }
  }
  return out;
}

function parseYoutubeRss(xml: string, channel: YoutubeSource): VideoCandidate[] {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
  const doc = parser.parse(xml) as { feed?: { entry?: unknown } };
  const raw = doc.feed?.entry;
  const entries = Array.isArray(raw) ? raw : raw !== undefined ? [raw] : [];
  const out: VideoCandidate[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const id = asText(rec["yt:videoId"]) || asText(rec.id).replace(/^yt:video:/, "");
    const title = asText(rec.title);
    const published = asText(rec.published);
    if (id === "" || title === "") continue;
    out.push({ id, title, published, channel });
  }
  return out;
}

export async function updateEpisodeVideosFromRss(): Promise<{ added: number; skipped: boolean; reason?: string }> {
  let catalog: EpisodeVideos;
  try {
    catalog = episodeVideosSchema.parse(JSON.parse(await readFile(EPISODE_VIDEOS, "utf8")));
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`episode-videos: could not read ${EPISODE_VIDEOS} (${reason})`);
    return { added: 0, skipped: true, reason };
  }

  let episodes: ReturnType<typeof episodeListSchema.parse>;
  try {
    episodes = episodeListSchema.parse(JSON.parse(await readFile(EPISODES_JSON, "utf8")));
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`episode-videos: could not read ${EPISODES_JSON} (${reason})`);
    return { added: 0, skipped: true, reason };
  }

  const videos: AuditVideo[] = [];
  const failures: string[] = [];
  const key = process.env.YOUTUBE_API_KEY?.trim() ?? "";
  let source = "RSS";
  if (key !== "") {
    try {
      videos.push(...(await loadApiUploads(key)));
      source = "YouTube Data API";
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      failures.push(`api: ${reason.replaceAll(key, "[redacted]")}`);
      console.warn("episode-videos: YouTube Data API failed; falling back to RSS");
    }
  }
  if (videos.length === 0) {
    source = "RSS";
    for (const channel of ["ccnt", "ccr", "flts"] as const) {
      try {
        const xml = await loadRss(YOUTUBE_RSS_URL[channel]);
        for (const entry of parseYoutubeRss(xml, channel)) {
          videos.push({
            id: entry.id,
            title: entry.title,
            published: entry.published,
            channel: entry.channel,
            durationSeconds: null,
            description: "",
          });
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        failures.push(`${channel}: ${reason}`);
      }
    }
  }

  if (videos.length === 0) {
    if (failures.length > 0) {
      console.warn(`episode-videos: RSS update skipped (${failures.join("; ")})`);
      return { added: 0, skipped: true, reason: failures.join("; ") };
    }
    console.log("episode-videos: RSS had no new uploads to match");
    return { added: 0, skipped: false };
  }

  const existing = new Map(
    catalog.items.filter((item) => item.youtubeId !== undefined).map((item) => [item.slug, item.youtubeId as string]),
  );
  const proposed = proposeEpisodeMatches(
    episodes.map((e) => ({ slug: e.slug, title: e.title, published: e.published, audioUrl: e.audioUrl, duration: e.duration })),
    videos,
    existing,
  );
  const incoming: EpisodeVideoItem[] = proposed.matches.map((m) => ({
    slug: m.slug,
    youtubeId: m.youtubeId,
    youtubeSource: m.youtubeSource,
  }));
  if (proposed.ambiguous.length > 0) {
    console.warn(`episode-videos: ${String(proposed.ambiguous.length)} ambiguous match(es) left unmapped`);
  }
  const merged = mergeVideoItems(catalog.items, incoming);
  const added = merged.filter((item) => item.youtubeId !== undefined).length - catalog.meta.youtube;
  if (added <= 0 && incoming.length === 0) {
    console.log(`episode-videos: ${String(videos.length)} ${source} videos, no new episode matches`);
    return { added: 0, skipped: false };
  }
  const next: EpisodeVideos = episodeVideosSchema.parse({
    meta: {
      generatedAt: new Date().toISOString(),
      youtube: merged.filter((item) => item.youtubeId !== undefined).length,
      rumble: merged.filter((item) => item.rumbleUrl !== undefined).length,
    },
    items: merged,
  });
  // Only rewrite when something new was attached.
  const before = new Set(catalog.items.filter((i) => i.youtubeId !== undefined).map((i) => `${i.slug}:${i.youtubeId}`));
  const afterNew = next.items.filter((i) => i.youtubeId !== undefined && !before.has(`${i.slug}:${i.youtubeId}`));
  if (afterNew.length === 0) {
    console.log(`episode-videos: ${String(videos.length)} new RSS videos, no new episode matches`);
    return { added: 0, skipped: false };
  }
  await writeFile(EPISODE_VIDEOS, `${JSON.stringify(next)}\n`);
  console.log(`episode-videos: added ${String(afterNew.length)} YouTube match(es) from ${source} -> ${EPISODE_VIDEOS}`);
  if (failures.length > 0) console.warn(`episode-videos: some feeds failed (${failures.join("; ")})`);
  return { added: afterNew.length, skipped: false };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await updateEpisodeVideosFromRss();
}
