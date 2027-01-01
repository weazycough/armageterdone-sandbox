// roundtable.tsx — the Canary Cry Roundtable of Knights, Dames and Barons
// (Ghost page-roundtable.hbs). The names are in app/lib/roundtable.ts.

import type * as React from "react";
import { SupportRow } from "../../components/support-row";
import { CcWordmark } from "../../components/cc-wordmark";
import { ButtonLink, Buttons, Section } from "../../components/page-parts";
import { MissionHeroFloor } from "../../components/mission-hero-floor";
import { asset } from "../../lib/asset";
import { pageTitle } from "../../lib/meta";
import { BARONS, KNIGHTS } from "../../lib/roundtable";

export const meta = () => pageTitle("The Canary Cry Roundtable");

export default function Roundtable(): React.ReactNode {
  return (
    <article className="page roundtable-page">
      <header className="roundtable-hero">
        <div className="container">
          <div className="roundtable-hero__grid">
            {/* No eyebrow and no corner brackets on this hero (Weazy's request). */}
            <div className="roundtable-hero__copy">
              <div style={{ padding: "var(--space-2) var(--space-4)" }}>
                {/* The description under the title is removed (Weazy's request). */}
                <h1>
                  <span className="sr-only">The Canary Cry{" "}</span>
                  <span className="roundtable-hero__wordmark" aria-hidden="true">
                    <CcWordmark />
                  </span>
                  <span className="roundtable-hero__title-main">Roundtable</span>
                </h1>
                <Buttons>
                  <ButtonLink href="/support/">Produce the show →</ButtonLink>
                  <ButtonLink href="#knights" variant="ghost">
                    See the Roundtable
                  </ButtonLink>
                </Buttons>
                {/* Moved up from its own section below the hero (Weazy's request);
                    its "Value-for-value model (2012 – present)" eyebrow is removed. */}
                <div className="roundtable-hero__knighthood">
                  <h2>Knighthood and Damehood</h2>
                  <p>
                    As you know, Canary Cry News Talk operates on the{" "}
                    <strong>Value-for-Value Model</strong>. Rather than exposing our listeners to a
                    single second of air-time to the corporate interests of
                    &quot;stakeholder-capitalism&quot; (see: The Great Reset), we believe that true
                    independent media is only possible when it is completely divorced from the
                    manipulative economic incentives of corporations.
                  </p>
                  <p>
                    That is why the Canary Cry Roundtable exists: to recognize and honor those on
                    the noble pursuit to support true, independent media.
                  </p>
                </div>
              </div>
            </div>
            <figure className="roundtable-hero__art">
              <img
                src={asset("images/roundtable/knighthood-mid.webp")}
                alt="Two Canary Cry knights with swords, art by Producer Pete"
              />
              <figcaption className="muted">Art by Producer Pete</figcaption>
            </figure>
          </div>
        </div>
      </header>

      <Section alt>
        <div className="roundtable-take-seat">
          <header className="roundtable-take-seat__head">
            <span className="eyebrow">Eligibility</span>
            <h2>How to take your seat at the Roundtable</h2>
            <p className="roundtable-take-seat__intro">
              Knighthood or Damehood titles are bestowed upon generous and longstanding Producers of
              Canary Cry News Talk. Without their tireless and selfless devotion to what The King is
              doing on earth, CCNT wouldn&apos;t be possible.
            </p>
          </header>
          <div className="roundtable-decree">
            <div className="roundtable-decree__backdrop" aria-hidden="true">
              <MissionHeroFloor />
              <span className="roundtable-decree__scan" />
            </div>
            <span className="shows-network__label roundtable-decree__label">EDICT // ROUNDTABLE</span>
            <blockquote className="roundtable-decree__text">
              <p>
                Therefore, let it be known that{" "}
                <strong>
                  any Canary Cry Producer who supports the show in the amount of $1000 or more
                </strong>{" "}
                (either in a single gift, or the cumulative sum over many years){" "}
                <strong>shall be granted the esteemed title of Knight or Dame</strong> of the Canary
                Cry Roundtable. Upon them shall be bestowed the rights, privileges, respect, and
                gratitude they have shown themselves worthy of.
              </p>
            </blockquote>
          </div>
          <div className="roundtable-take-seat__cta">
            <h3>Begin your journey, today</h3>
            <p>
              The Roundtable accepts any contribution: Patreon, Stripe, PayPal, or Cage Rattler
              Coffee club. All count toward the cumulative threshold.
            </p>
            <ButtonLink href="/support/">Produce the show!</ButtonLink>
          </div>
        </div>
      </Section>

      <Section id="knights">
        <header className="roundtable-tier-head">
          <figure>
            <img
              src={asset("images/roundtable/knighthood.webp")}
              alt="The Canary Cry coat of arms: a knight on horseback with the canary shield"
              width="220"
            />
          </figure>
          <div>
            <span className="eyebrow">The Roundtable</span>
            <h2>Canary Cry Knights and Dames</h2>
            <p className="muted">
              Numbers in parentheses indicate the cumulative episode count of their support. Listed
              in order of induction.
            </p>
          </div>
        </header>

        <ol className="roundtable-list">
          {KNIGHTS.map((k) => (
            <li key={k.name}>
              {k.name} <span className="ep">({k.ep})</span>
              {k.badge !== undefined && (
                <>
                  {" "}
                  <span className="badge">{k.badge}</span>
                </>
              )}
            </li>
          ))}
        </ol>
      </Section>

      <Section alt>
        <header className="roundtable-tier-head roundtable-tier-head--centered">
          <span className="eyebrow">Those whose support has crossed an even further threshold</span>
          <h2>Barons and Baronesses</h2>
        </header>
        <ul className="roundtable-barons">
          {BARONS.map((b) => (
            <li key={b.name}>
              <h3>{b.name}</h3>
              <p>
                {b.title} <span className="ep">({b.ep})</span>
              </p>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <div className="roundtable-thanks-layout">
          {/* No Agenda show logo (Weazy's request): beside the text on desktop,
              stacked above it on phones. */}
          <img
            className="roundtable-thanks__logo"
            src={asset("images/no-agenda-logo.jpg")}
            alt="No Agenda show logo"
            width={512}
            height={512}
            loading="lazy"
            decoding="async"
          />
          <div className="prose roundtable-thanks">
            <span className="eyebrow">Crackpot and Buzzkill</span>
            <h2>Thank you, John and Adam</h2>
            <p>
              In the introduction of the Canary Cry Roundtable of Knights and Dames we are following
              the example set forth by the <em>No Agenda Show</em>, co-hosted by tech journalist John
              C. Dvorak and co-inventor of the RSS feed Adam Curry (the Podfather).
            </p>
            <p>
              We believe the Value-for-Value model is the only true way to operate independently in
              this age of information overload and open corporate-incentivized tyranny in America and
              the world. We thank both John and Adam for their service.
            </p>
          </div>
        </div>
      </Section>

      <Section alt>
        <SupportRow eyebrow="Earn your seat" heading="The Roundtable is open" supportLabel="Ways to produce">
          Any contribution counts: Patreon, Stripe, PayPal, Cage Rattler Coffee, art, time.
          Cumulative production over the years qualifies the same as a single gift.
        </SupportRow>
      </Section>
    </article>
  );
}
