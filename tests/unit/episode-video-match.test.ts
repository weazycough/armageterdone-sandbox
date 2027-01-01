import { describe, expect, it } from "vite-plus/test";
import { parseYoutubeRss } from "../../scripts/update-episode-videos";
import { isClipLike, proposeEpisodeMatches, type AuditVideo } from "../../app/lib/episode-video-match";

const episode = {
  slug: "how-to-be-an-effective-flesh-ambassador-ccnt-994",
  title: "How to be an Effective FLESH AMBASSADOR | CCNT 994",
  published: "2026-12-15T07:11:00.000Z",
};

function video(partial: Partial<AuditVideo> & Pick<AuditVideo, "id" | "title">): AuditVideo {
  return {
    published: "2026-12-14T12:00:00.000Z",
    durationSeconds: 7000,
    channel: "ccnt",
    description: "",
    ...partial,
  };
}

describe("proposeEpisodeMatches", () => {
  it("matches a new episode by title and nearby date, preferring the official channel", () => {
    const result = proposeEpisodeMatches(
      [episode],
      [
        video({ id: "fltscopy001", title: "How to be an Effective FLESH AMBASSADOR!", channel: "flts" }),
        video({ id: "ccntcopy001", title: "How to be an Effective FLESH AMBASSADOR!", channel: "ccnt" }),
      ],
      new Map(),
    );
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]?.youtubeId).toBe("ccntcopy001");
    expect(result.matches[0]?.youtubeSource).toBe("ccnt");
  });

  it("does not map clips, shorts, or the clip channel", () => {
    const clip = video({ id: "clipclip001", title: "FLESH AMBASSADOR clip", channel: "tube-clips", durationSeconds: 400 });
    const short = video({ id: "shortshort1", title: "How to be an Effective FLESH AMBASSADOR! #shorts", durationSeconds: 45 });
    expect(isClipLike(clip)).toBe(true);
    expect(isClipLike(short)).toBe(true);
    const result = proposeEpisodeMatches([episode], [clip, short], new Map());
    expect(result.matches).toHaveLength(0);
  });

  it("does not replace an episode that already has a video", () => {
    const result = proposeEpisodeMatches(
      [episode],
      [video({ id: "ccntcopy001", title: "How to be an Effective FLESH AMBASSADOR!" })],
      new Map([[episode.slug, "already-mapped"]]),
    );
    expect(result.matches).toHaveLength(0);
  });

  it("matches an episode number found in the description when the title number is off", () => {
    const result = proposeEpisodeMatches(
      [{
        slug: "don-lemon-church-raid-alien-market-crash-golden-boy-nick-ccnt-908",
        title: "Don Lemon Church Raid, Alien Market Crash, Golden Boy Nick | CCNT 908",
        published: "2026-01-20T00:00:00.000Z",
      }],
      [video({
        id: "donlemon908",
        title: "Don Lemon Church Raid, Alien Market Crash, Golden Boy Nick | CCNT 907",
        published: "2026-01-19T23:48:54.000Z",
        description: "DON THE DREAM WALKER - 01.19.2026 - #908\nCanary Cry News Talk #908",
      })],
      new Map(),
    );
    expect(result.matches[0]?.youtubeId).toBe("donlemon908");
  });

  it("matches RSS videos that have no duration, using the feed description", () => {
    const xml = `<feed><entry>
      <yt:videoId>rssvideo001</yt:videoId>
      <title>A different headline for today</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=rssvideo001"/>
      <published>2026-12-14T12:00:00.000Z</published>
      <media:group><media:description>This is another episode of Canary Cry News Talk.
https://canarycrynewstalk.com/episodes/how-to-be-an-effective-flesh-ambassador-ccnt-994</media:description></media:group>
    </entry></feed>`;
    const parsed = parseYoutubeRss(xml, "ccnt");
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.durationSeconds).toBeNull();
    expect(parsed[0]?.description).toContain("another episode of Canary Cry News Talk");
    expect(parsed[0]?.url).toBe("https://www.youtube.com/watch?v=rssvideo001");
    expect(proposeEpisodeMatches([episode], parsed, new Map()).matches[0]?.youtubeId).toBe("rssvideo001");

    const guest = {
      slug: "invisible-scar-tissue-w-charles-anthony-solorio-ccr-210",
      title: "Invisible Scar Tissue w/ Charles Anthony Solorio | CCR 210",
      published: "2026-11-21T00:00:00.000Z",
    };
    const radio = video({
      id: "rsradio0001",
      title: "How God Healed His Invisible Scar Tissue Through a Supernatural Encounter",
      description: "In this episode of Canary Cry Radio, we sit down with Charles Anthony Solorio.",
      published: "2026-11-21T00:00:00.000Z",
      channel: "ccr",
      durationSeconds: null,
    });
    expect(proposeEpisodeMatches([guest], [radio], new Map()).matches[0]?.youtubeId).toBe("rsradio0001");
    const plain = video({ id: "rsplain0001", title: "How to be an Effective FLESH AMBASSADOR!", durationSeconds: null });
    expect(proposeEpisodeMatches([episode], [plain], new Map()).matches[0]?.youtubeId).toBe("rsplain0001");
  });

  it("excludes RSS shorts identified by their URL or title", () => {
    const entries = [
      ["shorturl001", "How to be an Effective FLESH AMBASSADOR!", "https://www.youtube.com/shorts/shorturl001"],
      ["shorttitle1", "How to be an Effective FLESH AMBASSADOR! #Shorts", "https://www.youtube.com/watch?v=shorttitle1"],
      ["shorttag001", "How to be an Effective FLESH AMBASSADOR! #Short", "https://www.youtube.com/watch?v=shorttag001"],
    ];
    const xml = "<feed>" + entries.map(([id, title, url]) =>
      "<entry><yt:videoId>" + id + "</yt:videoId><title>" + title + "</title><link rel=\"alternate\" href=\"" + url + "\"/><published>2026-12-14T12:00:00.000Z</published></entry>",
    ).join("") + "</feed>";
    const parsed = parseYoutubeRss(xml, "ccnt");
    expect(parsed).toHaveLength(3);
    for (const item of parsed) expect(isClipLike(item)).toBe(true);
    expect(proposeEpisodeMatches([episode], parsed, new Map()).matches).toHaveLength(0);
  });

});
