// supplydrop.tsx — the Supply Drop producer mailer (Ghost page-supplydrop.hbs).

import type * as React from "react";
import { CcWordmark } from "../../components/cc-wordmark";
import { SupportRow } from "../../components/support-row";
import {
  ButtonLink,
  Buttons,
  Feature,
  ProseSection,
  Section,
} from "../../components/page-parts";
import { asset } from "../../lib/asset";
import { pageTitle } from "../../lib/meta";

export const meta = () => pageTitle("The Supply Drop");

const SUBSCRIBE = "https://buy.stripe.com/dR6eWv1MG99W0mIeUU";

export default function SupplyDrop(): React.ReactNode {
  return (
    <article className="page product-page">
      <header className="product-hero">
        <div className="container">
          <div className="product-hero__inner">
            {/* No corner brackets on this hero (Weazy's request). */}
            <div>
              <div style={{ padding: "var(--space-3) var(--space-4)" }}>
                {/* White wordmark above the yellow title, matching the Roundtable hero. */}
                <div className="supply-hero-lockup">
                  <h1 className="hero-wordmark-title">
                    <span className="sr-only">Canary Cry{" "}</span>
                    <span className="roundtable-hero__wordmark" aria-hidden="true">
                      <CcWordmark />
                    </span>
                    <span className="supply-hero__title-main hero-wordmark-title__text">Supply Drop</span>
                  </h1>
                </div>
                <p className="product-hero__lede">
                  A thank-you campaign for producers of Canary Cry News Talk, by far the most
                  popular way to support the show.
                </p>
                <Buttons>
                  <ButtonLink href={SUBSCRIBE}>Subscribe ($33.33/mo) →</ButtonLink>
                  <ButtonLink
                    href="https://billing.stripe.com/p/login/8wM5kU3KPgUw5ZS8ww"
                    variant="ghost"
                  >
                    Manage subscription
                  </ButtonLink>
                </Buttons>
              </div>
            </div>
            <figure style={{ textAlign: "center" }}>
              <img
                className="product-hero__img"
                src={asset("images/supplydrop/supply-drop-cutout.webp")}
                srcSet={[408, 816, 1224]
                  .map(
                    (width) =>
                      asset(
                        width === 1224
                          ? "images/supplydrop/supply-drop-cutout.webp"
                          : `images/supplydrop/supply-drop-cutout-${width}.webp`,
                      ) + ` ${width}w`,
                  )
                  .join(", ")}
                sizes="(min-width: 900px) 408px, (min-width: 768px) min(408px, 85vw), min(408px, calc(85vw - 27px))"
                width={1224}
                height={1224}
                alt="Canary Cry Supply Drop graphic"
                style={{ objectFit: "contain" }}
                loading="lazy"
              />
            </figure>
          </div>
        </div>
      </header>

      <ProseSection>
        <span className="eyebrow">
          {/* One inline wrapper: the eyebrow is a flex row, so ordinary spaces
              at the edges of the text beside <em> would otherwise be dropped. */}
          <span>
            Produce the show <em>and</em> get cool stuff
          </span>
        </span>
        <h2>The most popular way to support</h2>
        <p>
          You can take back control over what media lives and what media dies, without the harmful,
          subtle, and diabolical influence of corporate advertisers, and in exchange for that
          simple act of producing, you get a physical thank-you in the mail.
        </p>
        <p>
          The Supply Drop is a curated <strong>quarterly mailer</strong> for $33.33/month producers:
          hats, DVDs, prepper supplies, GMO-free seeds, mugs, aprons, stickers, things that make
          the cage smaller and the canary louder.
        </p>
      </ProseSection>

      <Section alt>
        <div className="section__head">
          <h2>What&apos;s in it</h2>
        </div>
        <div className="product-features">
          <Feature title="📦 Quarterly box">
            A physical thank-you mailer arrives every quarter.
          </Feature>
          <Feature title="🎨 Producer merch">
            Hats, DVDs, prepper supplies, GMO-free seeds, mugs, aprons, stickers, surprises.
          </Feature>
          <Feature title="📜 Show-credit">Supply Drop producers are read live on air.</Feature>
          <Feature title="✋ Cancel anytime">
            Manage your subscription through Stripe&apos;s portal: no friction, no chase calls.
          </Feature>
        </div>
      </Section>

      <Section>
        <SupportRow
          closing
          eyebrow="Time, talent, treasure"
          heading="Subscribe to the Supply Drop"
          actions={
            <>
              <ButtonLink href={SUBSCRIBE}>Subscribe →</ButtonLink>
              <ButtonLink href="/support/" variant="ghost">
                Other ways to produce
              </ButtonLink>
            </>
          }
        >
          One of the simplest and most rewarding ways to participate in the Value-for-Value model.
        </SupportRow>
      </Section>
    </article>
  );
}
