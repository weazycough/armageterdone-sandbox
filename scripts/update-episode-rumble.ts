// update-episode-rumble.ts — append new official Rumble matches from the
// public CanaryCryNewsTalk channel pages and from Rumble links in show notes.
// No API key. Fails soft so builds still succeed if Rumble is unavailable.
//
//   node scripts/update-episode-rumble.ts
//
// Called from scripts/prepare-content.ts after the YouTube RSS update.

import { readFile, writeFile } from "node:fs/promises";
import { episodeListSchema } from "../app/lib/feed.ts";
import { episodeRumbleSchema } from "../app/lib/episode-videos.ts";
import {
  extractRumbleVideosFromHtml,
  proposeRumbleMatches,
  type RumbleCatalogVideo,
} from "../app/lib/episode-rumble-match.ts";
import { EPISODE_RUMBLE, EPISODES_JSON } from "../app/lib/paths.ts";

const CHANNEL = "https://rumble.com/c/CanaryCryNewsTalk";
const MAX_PAGES = 4;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

async function loadPage(url: string): Promise<{ status: number; html: string }> {
  let last = "unknown error";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "text/html" },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok || res.status === 404) return { status: res.status, html: await res.text() };
      last = "HTTP " + String(res.status);
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(last);
}

export async function fetchRumbleChannelCatalog(maxPages = MAX_PAGES): Promise<RumbleCatalogVideo[]> {
  const byId = new Map<string, RumbleCatalogVideo>();
  for (let page = 1; page <= maxPages; page += 1) {
    const url = page === 1 ? CHANNEL : CHANNEL + "?page=" + String(page);
    const { status, html } = await loadPage(url);
    if (status === 404) break;
    const found = extractRumbleVideosFromHtml(html);
    let added = 0;
    for (const video of found) {
      if (!byId.has(video.id)) {
        byId.set(video.id, video);
        added += 1;
      }
    }
    if (found.length === 0 || added === 0) break;
  }
  return [...byId.values()];
}

export async function updateEpisodeRumbleFromChannel(): Promise<void> {
  let catalog;
  try {
    catalog = episodeRumbleSchema.parse(JSON.parse(await readFile(EPISODE_RUMBLE, "utf8")));
  } catch (err) {
    console.warn("episode-rumble: could not read " + EPISODE_RUMBLE + " (" + (err instanceof Error ? err.message : String(err)) + ")");
    return;
  }
  let episodes;
  try {
    episodes = episodeListSchema.parse(JSON.parse(await readFile(EPISODES_JSON, "utf8")));
  } catch (err) {
    console.warn("episode-rumble: could not read " + EPISODES_JSON + " (" + (err instanceof Error ? err.message : String(err)) + ")");
    return;
  }

  let videos: RumbleCatalogVideo[] = [];
  try {
    videos = await fetchRumbleChannelCatalog();
  } catch (err) {
    console.warn("episode-rumble: channel fetch skipped (" + (err instanceof Error ? err.message : String(err)) + ")");
  }

  const proposed = proposeRumbleMatches(episodes, videos, catalog.items);
  if (proposed.ambiguous.length > 0) {
    console.warn("episode-rumble: " + String(proposed.ambiguous.length) + " ambiguous match(es) left unmapped");
  }
  if (proposed.matches.length === 0) {
    console.log("episode-rumble: " + String(videos.length) + " channel videos, no new episode matches");
    return;
  }
  const items = [...catalog.items, ...proposed.matches.map((match) => ({ slug: match.slug, rumbleUrl: match.rumbleUrl }))];
  items.sort((a, b) => a.slug.localeCompare(b.slug));
  const payload = {
    meta: {
      generatedAt: new Date().toISOString(),
      source: catalog.meta.source.includes("channel") ? catalog.meta.source : catalog.meta.source + "+channel",
      included: items.length,
    },
    items,
  };
  await writeFile(EPISODE_RUMBLE, JSON.stringify(payload, null, 2) + "\n");
  console.log("episode-rumble: added " + String(proposed.matches.length) + " Rumble match(es) -> " + EPISODE_RUMBLE);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("update-episode-rumble.ts") === true) {
  await updateEpisodeRumbleFromChannel();
}
