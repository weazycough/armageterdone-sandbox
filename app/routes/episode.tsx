// episode.tsx — one episode (Ghost post.hbs): title, date, artwork, the MP3
// in a native player, show notes (sanitised by app/lib/feed.ts, then cleaned
// of technical boilerplate), and a Value-for-Value band.

import type * as React from "react";
import { data, Link } from "react-router";
import type { Route } from "./+types/episode";
import { AudioPlayer } from "../components/audio-player";
import { PagerButton } from "../components/pagination";
import { ButtonLink } from "../components/page-parts";
import { V4vActions } from "../components/v4v-copy";
import { V4vMark } from "../components/v4v-mark";
import { asset } from "../lib/asset";
import { loadEpisodes } from "../lib/content.server";
import { youtubeWatchUrl } from "../lib/episode-videos";
import { episodeVideoOf } from "../lib/episode-videos.server";
import { formatCardDate, isoDay } from "../lib/dates";
import { formatDuration } from "../lib/duration";
import { episodePath, tagPath } from "../lib/paths";
import { cleanShowNotes } from "../lib/show-notes";
import { groupShowNotes } from "../lib/show-note-sections";
import { findShow, showOf } from "../lib/shows";

export function loader({ params }: Route.LoaderArgs) {
  const episodes = loadEpisodes();
  const index = episodes.findIndex((e) => e.slug === params.slug);
  if (index < 0) throw data(null, { status: 404 });
  const episode = episodes[index]!;
  const video = episodeVideoOf(episode.slug);
  const showSlug = showOf(episode);
  const show = showSlug !== null ? findShow(showSlug) : undefined;
  const neighbor = (e: (typeof episodes)[number]) => ({ slug: e.slug, title: e.title });
  return {
    episode,
    show:
      show !== undefined
        ? { slug: show.slug, title: show.title, logo: show.logo, logoSize: show.logoSize }
        : null,
    newer: index > 0 ? neighbor(episodes[index - 1]!) : null,
    older: index < episodes.length - 1 ? neighbor(episodes[index + 1]!) : null,
    youtubeHref: video?.youtubeId !== undefined ? youtubeWatchUrl(video.youtubeId) : null,
    rumbleHref: video?.rumbleUrl ?? null,
  };
}

export function meta({ loaderData }: Route.MetaArgs): Route.MetaDescriptors {
  return [{ title: `${loaderData.episode.title} — Canary Cry News Talk` }];
}

export default function Episode({ loaderData }: Route.ComponentProps): React.ReactNode {
  const { episode, show, newer, older, youtubeHref, rumbleHref } = loaderData;
  const art = episode.artUrl ?? asset("images/cc-logo.webp");
  const notes = cleanShowNotes(episode.notesHtml);
  const groupedNotes = groupShowNotes(notes);
  return (
    <div className="episode-page">
      <article>
        <header className="episode-hero">
          <div className="container episode-hero__inner">
            {show ? (
              <Link
                className="episode-hero__show"
                to={tagPath(show.slug)}
                aria-label={show.title}
              >
                <span
                  className="episode-hero__wordmark"
                  aria-hidden="true"
                  style={{
                    maskImage: `url(${asset(show.logo)})`,
                    WebkitMaskImage: `url(${asset(show.logo)})`,
                    aspectRatio: `${String(show.logoSize[0])} / ${String(show.logoSize[1])}`,
                  }}
                />
              </Link>
            ) : (
              <span className="episode-hero__show-fallback">Episode</span>
            )}
            <h1 className="episode-hero__title">{episode.title}</h1>
            <p className="episode-hero__meta">
              <time dateTime={isoDay(episode.published)}>{formatCardDate(episode.published)}</time>
              {episode.duration !== undefined && (
                <>
                  {" · "}
                  <span>{formatDuration(episode.duration)}</span>
                </>
              )}
            </p>
            <div className="episode-hero__art">
              <img src={art} alt={`Episode artwork for ${episode.title}`} width={600} height={600} />
            </div>
            <div className="episode-player">
              <AudioPlayer src={episode.audioUrl} type={episode.audioType} title={episode.title} />
            </div>
            {(youtubeHref !== null || rumbleHref !== null) && (
              <div className="episode-hero__watch">
                {youtubeHref !== null && (
                  <ButtonLink href={youtubeHref} variant="blue" newTab>
                    Watch on YouTube
                  </ButtonLink>
                )}
                {rumbleHref !== null && (
                  <ButtonLink href={rumbleHref} variant="ghost" newTab>
                    Watch on Rumble
                  </ButtonLink>
                )}
              </div>
            )}
            <nav className="pagination episode-pager" aria-label="Nearby episodes">
              <PagerButton
                className="pagination__btn newer-posts"
                to={newer ? episodePath(newer.slug) : null}
              >
                ← Newer
              </PagerButton>
              <PagerButton
                className="pagination__btn older-posts"
                to={older ? episodePath(older.slug) : null}
              >
                Older →
              </PagerButton>
            </nav>
          </div>
        </header>
        {notes.length > 0 && (
          <div className="episode-notes">
            <div className="container">
              <div className="episode-notes__head">
                <h2>Show notes</h2>
                <span className="episode-notes__rule" aria-hidden="true" />
              </div>
              {groupedNotes.intro.trim() !== "" && (
                <section className="prose" dangerouslySetInnerHTML={{ __html: groupedNotes.intro }} />
              )}
              {groupedNotes.sections.length > 0 && (
                <div className="episode-notes__sections">
                  {groupedNotes.sections.map((section, index) => (
                    <details className="episode-notes__section" key={index}>
                      <summary>{section.title}</summary>
                      <div
                        className="prose episode-notes__section-body"
                        dangerouslySetInnerHTML={{ __html: section.html }}
                      />
                    </details>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </article>
      <section className="episode-v4v" aria-label="Value for Value">
        <div className="container episode-v4v__inner">
          <div className="episode-v4v__brand">
            <V4vMark className="episode-v4v__mark" decorative />
          </div>
          <div className="episode-v4v__copy">
            <h2>Become a producer</h2>
            <p>
              Canary Cry doesn&apos;t run ads. The show survives on producers, people who return
              value for the value they received in <strong>time, talent, or treasure</strong>.
            </p>
          </div>
          <V4vActions className="episode-v4v__actions" />
        </div>
      </section>
    </div>
  );
}
