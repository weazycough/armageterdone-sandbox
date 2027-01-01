import { describe, expect, it } from "vite-plus/test";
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
});
