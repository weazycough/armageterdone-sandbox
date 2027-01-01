// artsubmission.tsx — the producer art submission page and gallery (Ghost
// page-artsubmission.hbs).

import type * as React from "react";
import { ArtGallery } from "../../components/art-gallery";
import { CcWordmark } from "../../components/cc-wordmark";
import { ButtonLink, Section } from "../../components/page-parts";
import { ART_RIBBON } from "../../lib/fan-art";
import { pageTitle } from "../../lib/meta";

export const meta = () => pageTitle("Art Submission Portal");

const FORM =
  "https://docs.google.com/forms/d/e/1FAIpQLSe_2COkOqBZrODNFLgZB8pALerwt6miCXw7qgiuOJvfSGjk3w/viewform";

export default function ArtSubmission(): React.ReactNode {
  return (
    <article className="page artsubmission-page">
      <header className="artsub-hero product-hero">
        <div className="container">
          {/* No corner brackets on this hero (Weazy's request). */}
          <div className="product-hero__inner artsub-hero__inner">
            <div>
              <div style={{ padding: "var(--space-3) var(--space-4)" }}>
                <h1 className="hero-wordmark-title">
                  <span className="sr-only">Canary Cry{" "}</span>
                  <span className="roundtable-hero__wordmark" aria-hidden="true">
                    <CcWordmark />
                  </span>
                  <span className="artsub-hero__title-main hero-wordmark-title__text">Art Submissions</span>
                </h1>
                <p className="product-hero__lede artsub-hero__lede">
                  Canary Cry News Talk is a podcast offering therapeutic reflection on our troubling
                  world. Producers express the show&apos;s themes, moments, and even its jokes through
                  art.
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <Section>
        <div className="artsub-cta">
          <div className="artsub-cta__copy">
            <span className="eyebrow">Submit your art</span>
            <h2>
              The Value-for-Value model
              <br />
              includes art
            </h2>
            <p>
              We love profiling the talents of our producers. It&apos;s a core resource for the
              ever-growing Canary Cry culture. While we make every attempt to credit and present all
              art submitted, submissions are not guaranteed to appear on the next episode.
            </p>
            <p>
              <strong>
                Submit your art and participate in the Value-for-Value model as a producer of the
                show.
              </strong>
            </p>
          </div>
          <aside className="artsub-cta__form">
            <p className="muted" style={{ marginBottom: "var(--space-3)" }}>
              Google Form (opens in a new tab)
            </p>
            {/* Ghost: .artsub-cta__form .btn, full width and larger. */}
            <ButtonLink href={FORM} newTab className="w-full px-[1.2rem] py-4 text-[0.95rem]">
              Click here to upload art&nbsp;→
            </ButtonLink>
          </aside>
        </div>
      </Section>

      {/* Same art wall as the Home page: black header band, yellow rule, script +
          big Playfair title, and the submit pill straddling the blue wall. */}
      <section className="art-ribbon">
        <div className="container">
          <div className="art-ribbon__head">
            <span className="art-ribbon__rule" aria-hidden="true" />
            <h2 className="art-ribbon__title">
              <span className="art-ribbon__script">Producer</span>
              <span className="art-ribbon__big">Art Wall</span>
            </h2>
            <p>Tap any thumbnail to view the full piece. Press Esc or tap outside to close.</p>
            <a
              className="art-ribbon__submit"
              href={FORM}
              target="_blank"
              rel="noopener noreferrer"
            >
              Submit your art
            </a>
          </div>
          <ArtGallery tiles={ART_RIBBON} />
        </div>
      </section>
    </article>
  );
}
