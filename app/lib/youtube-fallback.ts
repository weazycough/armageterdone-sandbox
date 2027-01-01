// youtube-fallback.ts — pure URL builders and fallback state transitions for
// the episode YouTube embed. Kept framework-free so unit tests can cover every
// fallback branch directly.

export const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
export const YOUTUBE_PLACEHOLDER_MAX_WIDTH = 120;
export const YOUTUBE_FATAL_ERROR_CODES = new Set<number>([2, 5, 100, 101, 150]);

export type EpisodeMediaState = "fallback" | "facade" | "playing";

export type EpisodeMediaEvent =
  | { type: "thumbnail_loaded"; naturalWidth: number; naturalHeight?: number }
  | { type: "thumbnail_error" }
  | { type: "play_clicked" }
  | { type: "player_error"; code?: unknown }
  | { type: "player_timeout" }
  | { type: "reset" };

export function isValidYoutubeId(id: string | null | undefined): id is string {
  return typeof id === "string" && YOUTUBE_ID_PATTERN.test(id);
}

export function youtubeThumbnailUrl(
  id: string,
  quality: "hqdefault" | "mqdefault" = "hqdefault",
): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/${quality}.jpg`;
}

export function youtubeEmbedUrl(
  id: string,
  options: { autoplay?: boolean; origin?: string } = {},
): string {
  const params = new URLSearchParams({
    rel: "0",
    enablejsapi: "1",
  });
  if (options.autoplay) params.set("autoplay", "1");
  if (options.origin && /^https?:\/\//.test(options.origin)) {
    params.set("origin", options.origin);
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params.toString()}`;
}

/**
 * YouTube returns a 120x90 grey placeholder image (HTTP 200 or 404) for
 * deleted, private, or nonexistent videos on mqdefault/hqdefault.
 */
export function isUnavailableThumbnail(naturalWidth: number, naturalHeight?: number): boolean {
  if (!Number.isFinite(naturalWidth) || naturalWidth <= YOUTUBE_PLACEHOLDER_MAX_WIDTH) {
    return true;
  }
  if (naturalHeight !== undefined && (!Number.isFinite(naturalHeight) || naturalHeight <= 0)) {
    return true;
  }
  return false;
}

export function isFatalYoutubePlayerError(code: unknown): boolean {
  return typeof code === "number" && YOUTUBE_FATAL_ERROR_CODES.has(code);
}

export function initialEpisodeMediaState(): EpisodeMediaState {
  return "fallback";
}

/** Video is shown only after the client verifies the thumbnail. */
export function isEpisodeVideoShown(
  youtubeId: string | null | undefined,
  state: EpisodeMediaState,
): boolean {
  return isValidYoutubeId(youtubeId) && state !== "fallback";
}

export function showYoutubeWatchButton(
  youtubeHref: string | null | undefined,
  youtubeId: string | null | undefined,
  state: EpisodeMediaState,
): boolean {
  return youtubeHref != null && !isEpisodeVideoShown(youtubeId, state);
}

export function reduceEpisodeMediaState(
  state: EpisodeMediaState,
  event: EpisodeMediaEvent,
): EpisodeMediaState {
  switch (event.type) {
    case "thumbnail_loaded":
      if (isUnavailableThumbnail(event.naturalWidth, event.naturalHeight)) {
        return "fallback";
      }
      return state === "fallback" ? "facade" : state;
    case "thumbnail_error":
    case "player_timeout":
    case "reset":
      return "fallback";
    case "play_clicked":
      return state === "facade" ? "playing" : state;
    case "player_error":
      if (event.code === undefined || isFatalYoutubePlayerError(event.code)) {
        return "fallback";
      }
      return state;
  }
}
