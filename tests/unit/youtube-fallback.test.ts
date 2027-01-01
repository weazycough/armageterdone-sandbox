// youtube-fallback.test.ts — unit tests for YouTube embed URLs, unavailable
// thumbnail detection, IFrame API error classification, and fallback transitions.

import { describe, expect, it } from "vite-plus/test";
import {
  initialEpisodeMediaState,
  isFatalYoutubePlayerError,
  isUnavailableThumbnail,
  isValidYoutubeId,
  reduceEpisodeMediaState,
  showYoutubeWatchButton,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from "../../app/lib/youtube-fallback";

describe("youtube-fallback", () => {
  it("validates 11-character YouTube IDs", () => {
    expect(isValidYoutubeId("r50Q2vtGAy8")).toBe(true);
    expect(isValidYoutubeId("C6vti_F-ckE")).toBe(true);
    expect(isValidYoutubeId(null)).toBe(false);
    expect(isValidYoutubeId(undefined)).toBe(false);
    expect(isValidYoutubeId("")).toBe(false);
    expect(isValidYoutubeId("too-short")).toBe(false);
    expect(isValidYoutubeId("bad/chars!!")).toBe(false);
  });

  it("builds youtube-nocookie.com embed URLs with JS API enabled", () => {
    expect(youtubeEmbedUrl("r50Q2vtGAy8")).toBe(
      "https://www.youtube-nocookie.com/embed/r50Q2vtGAy8?rel=0&enablejsapi=1",
    );
    expect(
      youtubeEmbedUrl("r50Q2vtGAy8", { autoplay: true, origin: "https://example.com" }),
    ).toBe(
      "https://www.youtube-nocookie.com/embed/r50Q2vtGAy8?rel=0&enablejsapi=1&autoplay=1&origin=https%3A%2F%2Fexample.com",
    );
    // Ignores non-http(s) origins
    expect(youtubeEmbedUrl("r50Q2vtGAy8", { origin: "null" })).toBe(
      "https://www.youtube-nocookie.com/embed/r50Q2vtGAy8?rel=0&enablejsapi=1",
    );
  });

  it("builds i.ytimg.com thumbnail URLs", () => {
    expect(youtubeThumbnailUrl("r50Q2vtGAy8")).toBe(
      "https://i.ytimg.com/vi/r50Q2vtGAy8/hqdefault.jpg",
    );
    expect(youtubeThumbnailUrl("r50Q2vtGAy8", "mqdefault")).toBe(
      "https://i.ytimg.com/vi/r50Q2vtGAy8/mqdefault.jpg",
    );
  });

  it("detects YouTube's 120x90 unavailable placeholder thumbnail", () => {
    expect(isUnavailableThumbnail(120, 90)).toBe(true);
    expect(isUnavailableThumbnail(0, 0)).toBe(true);
    expect(isUnavailableThumbnail(Number.NaN)).toBe(true);
    expect(isUnavailableThumbnail(480, 0)).toBe(true);
    expect(isUnavailableThumbnail(320, 180)).toBe(false);
    expect(isUnavailableThumbnail(480, 360)).toBe(false);
  });

  it("classifies fatal YouTube IFrame API error codes", () => {
    for (const code of [2, 5, 100, 101, 150]) {
      expect(isFatalYoutubePlayerError(code)).toBe(true);
    }
    expect(isFatalYoutubePlayerError(0)).toBe(false);
    expect(isFatalYoutubePlayerError("100")).toBe(false);
    expect(isFatalYoutubePlayerError(undefined)).toBe(false);
  });

  it("transitions from fallback -> facade -> playing and falls back on every failure", () => {
    expect(initialEpisodeMediaState()).toBe("fallback");

    // Valid thumbnail upgrades fallback to facade
    const facade = reduceEpisodeMediaState("fallback", {
      type: "thumbnail_loaded",
      naturalWidth: 480,
      naturalHeight: 360,
    });
    expect(facade).toBe("facade");

    // 120px placeholder stays in fallback
    expect(
      reduceEpisodeMediaState("fallback", {
        type: "thumbnail_loaded",
        naturalWidth: 120,
        naturalHeight: 90,
      }),
    ).toBe("fallback");

    // Clicking play transitions facade -> playing
    const playing = reduceEpisodeMediaState(facade, { type: "play_clicked" });
    expect(playing).toBe("playing");

    // Clicking play from fallback does nothing
    expect(reduceEpisodeMediaState("fallback", { type: "play_clicked" })).toBe("fallback");

    // Thumbnail error, fatal player error, generic player error, and timeout all revert to fallback
    expect(reduceEpisodeMediaState(facade, { type: "thumbnail_error" })).toBe("fallback");
    expect(reduceEpisodeMediaState(playing, { type: "player_error", code: 100 })).toBe("fallback");
    expect(reduceEpisodeMediaState(playing, { type: "player_error", code: 150 })).toBe("fallback");
    expect(reduceEpisodeMediaState(playing, { type: "player_error" })).toBe("fallback");
    expect(reduceEpisodeMediaState(playing, { type: "player_timeout" })).toBe("fallback");
    expect(reduceEpisodeMediaState(playing, { type: "reset" })).toBe("fallback");
  });
  it("hides Watch on YouTube only while the video is shown and restores it on fallback", () => {
    const href = "https://www.youtube.com/watch?v=r50Q2vtGAy8";
    const id = "r50Q2vtGAy8";
    const visible = (state: ReturnType<typeof initialEpisodeMediaState>) =>
      showYoutubeWatchButton(href, id, state);

    expect(visible(initialEpisodeMediaState())).toBe(true);
    const facade = reduceEpisodeMediaState("fallback", {
      type: "thumbnail_loaded",
      naturalWidth: 480,
      naturalHeight: 360,
    });
    expect(visible(facade)).toBe(false);
    const playing = reduceEpisodeMediaState(facade, { type: "play_clicked" });
    expect(visible(playing)).toBe(false);

    for (const event of [
      { type: "thumbnail_error" },
      { type: "thumbnail_loaded", naturalWidth: 120, naturalHeight: 90 },
      { type: "reset" },
    ] as const) {
      expect(visible(reduceEpisodeMediaState(facade, event))).toBe(true);
    }
    for (const event of [
      { type: "player_error", code: 150 },
      { type: "player_error" },
      { type: "player_timeout" },
    ] as const) {
      expect(visible(reduceEpisodeMediaState(playing, event))).toBe(true);
    }

    expect(showYoutubeWatchButton(href, null, "facade")).toBe(true);
    expect(showYoutubeWatchButton(href, "invalid", "fallback")).toBe(true);
    expect(showYoutubeWatchButton(null, null, "fallback")).toBe(false);
    expect(showYoutubeWatchButton(null, id, "facade")).toBe(false);
  });
});
