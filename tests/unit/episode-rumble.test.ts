import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { episodeRumbleSchema } from "../../app/lib/episode-videos";
import {
  extractRumbleVideosFromHtml,
  proposeRumbleMatches,
  type RumbleCatalogVideo,
} from "../../app/lib/episode-rumble-match";
import { EPISODE_RUMBLE } from "../../app/lib/paths";

const RUMBLE_URL = /^https:\/\/(?:www\.)?rumble\.com\/v[0-9a-z]+(?:-[\w.-]+)?\.html\/?$/i;

describe("episode rumble map", () => {
  const catalog = episodeRumbleSchema.parse(JSON.parse(readFileSync(EPISODE_RUMBLE, "utf8")));

  it("contains valid unique rumble.com URLs, one per episode", () => {
    expect(catalog.items.length).toBeGreaterThan(700);
    expect(catalog.meta.included).toBe(catalog.items.length);
    const urls = catalog.items.map((item) => item.rumbleUrl);
    const slugs = catalog.items.map((item) => item.slug);
    expect(urls.every((url) => RUMBLE_URL.test(url))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

function video(partial: Partial<RumbleCatalogVideo> & Pick<RumbleCatalogVideo, "id" | "title" | "date">): RumbleCatalogVideo {
  return {
    url: "https://rumble.com/" + partial.id + "-example.html",
    duration: null,
    ...partial,
  };
}

describe("rumble matching", () => {
  it("reads video objects embedded in a channel page", () => {
    const html = '<script type="application/json">' + JSON.stringify({
      items: [{
        object_type: "video",
        permalink_id: "v7k1g6c",
        url: "https://rumble.com/v7k1g6c-how-they-hijacked-bible-prophecy-with-universal-beast-income.html",
        title: "How They HIJACKED Bible Prophecy with UNIVERSAL BEAST INCOME!",
        upload_date: "2026-12-16T22:47:31+00:00",
        duration: 8079,
      }],
    }) + "</script>";
    const found = extractRumbleVideosFromHtml(html);
    expect(found).toHaveLength(1);
    expect(found[0]?.id).toBe("v7k1g6c");
    expect(found[0]?.duration).toBe(8079);
  });

  it("matches an exact title on a nearby date and ignores an existing mapping", () => {
    const episodes = [
      { slug: "hijacked", title: "How They HIJACKED Bible Prophecy with UNIVERSAL BEAST INCOME | CCNT 995", published: "2026-12-17T12:00:00.000Z", duration: "02:13:09" },
      { slug: "already", title: "Already Mapped Episode", published: "2026-12-01T12:00:00.000Z" },
    ];
    const videos = [
      video({ id: "v7k1g6c", title: "How They HIJACKED Bible Prophecy with UNIVERSAL BEAST INCOME!", date: "2026-12-16T22:47:31+00:00", duration: 8079 }),
      video({ id: "vold", title: "Already Mapped Episode", date: "2026-12-01T12:00:00.000Z" }),
    ];
    const result = proposeRumbleMatches(episodes, videos, [{ slug: "already", rumbleUrl: "https://rumble.com/vold-already.html" }]);
    expect(result.matches.map((m) => m.slug)).toEqual(["hijacked"]);
    expect(result.ambiguous).toEqual([]);
  });

  it("uses a Rumble link in the episode notes when the link matches the title", () => {
    const episodes = [{
      slug: "bunker-004",
      title: "Urban Techno-Prepping, Spiritual Prepping, and Mis-Prepping - Basil's Bunker 004",
      published: "2024-06-25T12:00:00.000Z",
      notesHtml: '<a href="https://rumble.com/v52xkce-urban-techno-prepping-spiritual-prepping-and-mis-prepping-basils-bunker-004.html">Rumble</a>',
    }];
    const result = proposeRumbleMatches(episodes, [], []);
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]?.videoId).toBe("v52xkce");
    expect(result.matches[0]?.method).toBe("notes");
  });

  it("matches a retitled upload when the notes name the same topics and the duration is close", () => {
    const episodes = [{
      slug: "this-three-shall-pass-flyby",
      title: "This THREE Shall Pass - FlyBy",
      published: "2026-12-04T21:23:00.000Z",
      duration: "01:46:22",
      notesHtml: "Recorded live on 12.02.2026 warren buffet passes michael cane passes epstein enforcement bill passes",
    }];
    const videos = [
      video({
        id: "v7ja5hq",
        title: "Michael Cane, Warren Buffet, Epstein Disclosure Bill, all PASSED - Hold on tight!",
        date: "2026-12-02T21:33:04+00:00",
        duration: 6499,
      }),
    ];
    const result = proposeRumbleMatches(episodes, videos, []);
    expect(result.matches[0]?.slug).toBe("this-three-shall-pass-flyby");
    expect(result.matches[0]?.method).toBe("notes-topic");
  });

  it("leaves a video unmapped when two episodes fit it equally", () => {
    const episodes = [
      { slug: "bonus-psalm", title: "BONUS CONTENT - Beyond the Verse, Psalm 82, Canary Cry Call Ins", published: "2025-02-22T12:00:00.000Z" },
      { slug: "bonus-rev", title: "BONUS CONTENT - Beyond the Verse, Revelation 12, Canary Cry Call Ins", published: "2025-02-17T12:00:00.000Z" },
    ];
    const videos = [
      video({ id: "v6n7ki0", title: 'Canary Cry Call-Ins & "The Divine Council of God" Beyond the Verse!', date: "2025-02-20T12:00:00.000Z" }),
    ];
    const result = proposeRumbleMatches(episodes, videos, []);
    expect(result.matches).toEqual([]);
  });

  it("treats duplicate uploads of the same recording as one match", () => {
    const episodes = [{
      slug: "burning-man",
      title: "FLYBY: Basil Trapped at Burning Man 2023!",
      published: "2023-09-04T12:00:00.000Z",
      duration: "08:10",
    }];
    const videos = [
      video({ id: "v3emi7z", title: "FLYBY: Basil Trapped at Burning Man 2023!", date: "2023-09-04T10:00:00.000Z", duration: 537 }),
      video({ id: "v3fq4ch", title: "FLYBY: Basil Trapped at Burning Man 2023!", date: "2023-09-04T12:00:00.000Z", duration: 530 }),
    ];
    const result = proposeRumbleMatches(episodes, videos, []);
    expect(result.matches).toHaveLength(1);
    expect(result.ambiguous).toEqual([]);
  });

  it("does not match a clip or a bad version", () => {
    const episodes = [{ slug: "clip-ep", title: "BlackRock ESG Great Reset Take Over of Housing", published: "2021-06-18T12:00:00.000Z" }];
    const videos = [
      video({ id: "viqcv3", title: "BlackRock ESG Great Reset Take Over of Housing, Banking and Brains! (Clip CCNT)", date: "2021-06-18T12:00:00.000Z" }),
    ];
    const result = proposeRumbleMatches(episodes, videos, []);
    expect(result.matches).toEqual([]);
  });
});
