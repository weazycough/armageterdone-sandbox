// episode-media.tsx — progressive-enhancement YouTube embed for episode pages.
//
// SSR and initial HTML always render the episode artwork and native <audio>
// player so no-JS visitors, crawlers, and static checks get working audio with
// zero third-party requests. On the client, when a valid youtubeId exists, we
// probe YouTube's thumbnail (rejecting errors, timeouts, and YouTube's 120x90
// "video unavailable" placeholder) before swapping in a lightweight 16:9
// click-to-play facade. Clicking Play mounts a youtube-nocookie.com iframe and
// wires the YouTube IFrame API onError + a load timeout; any failure reverts
// immediately to the artwork + audio player, which stays in the DOM either way.

import * as React from "react";
import { AudioPlayer } from "./audio-player";
import {
  type EpisodeMediaState,
  initialEpisodeMediaState,
  isEpisodeVideoShown,
  isValidYoutubeId,
  reduceEpisodeMediaState,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from "../lib/youtube-fallback";

const THUMBNAIL_TIMEOUT_MS = 6000;
const PLAYER_TIMEOUT_MS = 8000;
const YT_IFRAME_API_SRC = "https://www.youtube.com/iframe_api";

interface YoutubePlayerInstance {
  destroy?: () => void;
}

interface YoutubeNamespace {
  Player: new (
    element: HTMLIFrameElement,
    options: {
      events?: {
        onReady?: () => void;
        onError?: (event: { data?: unknown }) => void;
      };
    },
  ) => YoutubePlayerInstance;
}

declare global {
  interface Window {
    YT?: YoutubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YoutubeNamespace> | null = null;

function loadYoutubeIframeApi(): Promise<YoutubeNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("No window"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YoutubeNamespace>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error("YouTube IFrame API timeout"));
    }, PLAYER_TIMEOUT_MS);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      previousReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error("YouTube IFrame API unavailable"));
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${YT_IFRAME_API_SRC}"]`,
    );
    if (existing) return;

    const script = document.createElement("script");
    script.src = YT_IFRAME_API_SRC;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      ytApiPromise = null;
      reject(new Error("YouTube IFrame API failed to load"));
    };
    document.head.appendChild(script);
  });

  return ytApiPromise;
}

export interface EpisodeMediaProps {
  youtubeId: string | null;
  title: string;
  artSrc: string;
  audioSrc: string;
  audioType: string;
  renderWatchButtons?: (state: EpisodeMediaState) => React.ReactNode;
}

export function EpisodeMedia({
  youtubeId,
  title,
  artSrc,
  audioSrc,
  audioType,
  renderWatchButtons,
}: EpisodeMediaProps): React.ReactNode {
  const validId = isValidYoutubeId(youtubeId) ? youtubeId : null;
  const [state, dispatch] = React.useReducer(
    reduceEpisodeMediaState,
    undefined,
    initialEpisodeMediaState,
  );
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);

  // Probe the YouTube thumbnail on mount / episode change before showing the facade.
  React.useEffect(() => {
    dispatch({ type: "reset" });
    if (validId === null) return;

    let cancelled = false;
    const probe = new Image();
    probe.referrerPolicy = "no-referrer";

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) dispatch({ type: "thumbnail_error" });
    }, THUMBNAIL_TIMEOUT_MS);

    probe.onload = () => {
      window.clearTimeout(timeoutId);
      if (!cancelled) {
        dispatch({
          type: "thumbnail_loaded",
          naturalWidth: probe.naturalWidth,
          naturalHeight: probe.naturalHeight,
        });
      }
    };

    probe.onerror = () => {
      window.clearTimeout(timeoutId);
      if (!cancelled) dispatch({ type: "thumbnail_error" });
    };

    probe.src = youtubeThumbnailUrl(validId, "hqdefault");

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      probe.onload = null;
      probe.onerror = null;
    };
  }, [validId]);

  // When playing, wire YouTube IFrame API onError and a load timeout.
  React.useEffect(() => {
    if (state !== "playing" || validId === null) return;
    const iframe = iframeRef.current;
    if (iframe === null) return;

    let cancelled = false;
    let player: YoutubePlayerInstance | null = null;

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) dispatch({ type: "player_timeout" });
    }, PLAYER_TIMEOUT_MS);

    loadYoutubeIframeApi()
      .then((YT) => {
        if (cancelled || iframeRef.current !== iframe) return;
        player = new YT.Player(iframe, {
          events: {
            onReady: () => {
              window.clearTimeout(timeoutId);
            },
            onError: (event) => {
              window.clearTimeout(timeoutId);
              if (!cancelled) {
                dispatch({ type: "player_error", code: event.data });
              }
            },
          },
        });
      })
      .catch(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled) dispatch({ type: "player_timeout" });
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      try {
        player?.destroy?.();
      } catch {
        // Ignore teardown errors if the iframe was already detached.
      }
    };
  }, [state, validId]);

  const showVideo = isEpisodeVideoShown(validId, state);
  const origin = typeof window !== "undefined" ? window.location.origin : undefined;

  return (
    <>
      {showVideo && validId !== null && (
        <div className="episode-video">
          {state === "facade" ? (
            <button
              type="button"
              className="episode-video__facade"
              onClick={() => dispatch({ type: "play_clicked" })}
              aria-label={`Play video: ${title}`}
              title={`Play video: ${title}`}
            >
              <img
                className="episode-video__thumb"
                src={youtubeThumbnailUrl(validId, "hqdefault")}
                alt={`Video thumbnail for ${title}`}
                width={480}
                height={360}
                referrerPolicy="no-referrer"
                onError={() => dispatch({ type: "thumbnail_error" })}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  dispatch({
                    type: "thumbnail_loaded",
                    naturalWidth: img.naturalWidth,
                    naturalHeight: img.naturalHeight,
                  });
                }}
              />
              <span className="episode-video__play" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
                  <path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11.02-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z" />
                </svg>
              </span>
            </button>
          ) : (
            <iframe
              ref={iframeRef}
              className="episode-video__frame"
              src={youtubeEmbedUrl(validId, { autoplay: true, origin })}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onError={() => dispatch({ type: "player_error" })}
            />
          )}
        </div>
      )}
      <div className="episode-media__fallback" hidden={showVideo}>
        <div className="episode-hero__art">
          <img src={artSrc} alt={`Episode artwork for ${title}`} width={600} height={600} />
        </div>
        <div className="episode-player">
          <AudioPlayer src={audioSrc} type={audioType} title={title} />
        </div>
      </div>
      {renderWatchButtons?.(state)}
    </>
  );
}
