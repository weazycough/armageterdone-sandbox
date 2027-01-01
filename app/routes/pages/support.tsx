// support.tsx — Become a Producer: every way to support the show (Ghost
// page-support.hbs).

import type * as React from "react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import {
  ButtonLink,
  Buttons,
  Section,
  Tier,
  Tiers,
} from "../../components/page-parts";
import { WallHead } from "../../components/episode-wall";
import { SupportHero } from "../../components/support-hero";
import { SmartLink } from "../../components/smart-link";
import { TalentGlyph, TimeGlyph, TreasureGlyph } from "../../components/ttt-glyphs";
import { V4vWordmark } from "../../components/v4v-wordmark";
import { asset } from "../../lib/asset";
import { pageTitle } from "../../lib/meta";

export const meta = () => pageTitle("Become a Producer");

const OTHER_PATHS = [
  {
    href: "https://cagerattlercoffee.com/",
    eyebrow: "Drink the discernment",
    icon: "coffee" as OtherWayIconName,
    title: "Cage Rattler Coffee",
    text: "Producer-roasted coffee. Every bag funds the show.",
  },
  {
    href: "/supplydrop/",
    eyebrow: "Monthly mailer",
    icon: "box" as OtherWayIconName,
    title: "Supply Drop",
    text: "The most popular producer tier: a physical thank-you box.",
  },
  {
    href: "/tshirt/",
    eyebrow: "Producer artwork",
    icon: "shirt" as OtherWayIconName,
    title: "T-Shirt Council",
    text: "Years of producer art you can wear.",
  },
  {
    href: "/roundtable/",
    eyebrow: "$1000+ cumulative",
    icon: "crown" as OtherWayIconName,
    title: "Roundtable Knighthood",
    text: "The honored tier of long-standing producers.",
  },
];


type OtherWayIconName = "coffee" | "box" | "shirt" | "crown" | "crypto" | "card" | "mail";

const OTHER_WAY_ICONS: Record<OtherWayIconName, React.ReactNode> = {
  coffee: (
    <>
      <path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z" />
      <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3m5-3v3M3 22h16" />
    </>
  ),
  box: (
    <>
      <path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z" />
      <path d="m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5" />
    </>
  ),
  shirt: <path d="m8.5 3-6 3.5L1 11l4.5 2V21h13v-8L23 11l-1.5-4.5-6-3.5a3.5 3.5 0 0 1-7 0Z" />,
  crown: (
    <>
      <path d="m3 6 4.5 5L12 4l4.5 7L21 6l-2 12H5L3 6Z" />
      <path d="M5 21h14" />
    </>
  ),
  crypto: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9 7h4.5a2.5 2.5 0 0 1 0 5H9h5a2.5 2.5 0 0 1 0 5H9V7Zm1-2v2m3-2v2m-3 10v2m3-2v2" />
    </>
  ),
  card: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 15h4" />
    </>
  ),
  mail: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="m3 7 9 7 9-7" />
    </>
  ),
};

function OtherWayMark({ icon, linked = true }: { icon: OtherWayIconName; linked?: boolean }) {
  return (
    <span className="other-path__marks" aria-hidden="true">
      <span className="other-path__icon">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          {OTHER_WAY_ICONS[icon]}
        </svg>
      </span>
      {linked && (
        <span className="other-path__arrow">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            focusable="false"
          >
            <path d="M7 17 17 7M7 7h10v10" />
          </svg>
        </span>
      )}
    </span>
  );
}

function SupportHead({
  eyebrow,
  title,
  eyebrowClassName = "eyebrow",
}: {
  eyebrow: string;
  title: string;
  eyebrowClassName?: string;
}): React.ReactNode {
  return (
    <>
      <span className={eyebrowClassName}>{eyebrow}</span>
      <WallHead title={title} />
    </>
  );
}

const MOBILE_TITLE_SELECTOR =
  ":is(#one-time, #monthly, #executive, #other-ways) .ep-wall__heading";

/** Match each mobile underline to the widest rendered line of its title. */
function useMobileTitleRules(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const headings = [...root.querySelectorAll<HTMLElement>(MOBILE_TITLE_SELECTOR)];
    const media = window.matchMedia("(max-width: 767px)");
    let active = true;
    const update = () => {
      if (!active) return;
      for (const heading of headings) {
        if (!media.matches) {
          heading.style.removeProperty("--support-title-rule");
          continue;
        }
        const range = document.createRange();
        range.selectNodeContents(heading);
        const rects = [...range.getClientRects()].filter((rect) => rect.width > 0);
        if (rects.length === 0) continue;
        const left = heading.getBoundingClientRect().left;
        const right = Math.max(...rects.map((rect) => rect.right));
        heading.style.setProperty("--support-title-rule", `${(right - left).toFixed(2)}px`);
      }
    };
    const observer = new ResizeObserver(update);
    for (const heading of headings) {
      if (heading.parentElement) observer.observe(heading.parentElement);
    }
    media.addEventListener("change", update);
    document.fonts.addEventListener("loadingdone", update);
    void document.fonts.ready.then(update);
    update();
    return () => {
      active = false;
      observer.disconnect();
      media.removeEventListener("change", update);
      document.fonts.removeEventListener("loadingdone", update);
    };
  }, [ref]);
}

export default function Support(): React.ReactNode {
  const articleRef = useRef<HTMLElement>(null);
  useMobileTitleRules(articleRef);
  return (
    <article ref={articleRef} className="page support-page">
      <SupportHero />

      <Section>
        <header className="support-model">
          <div className="support-model__brand">
            <h2 className="support-model__heading">
              <span className="sr-only">Value for Value</span>
              <V4vWordmark className="support-model__mark" decorative />
            </h2>
            <span className="support-model__rule" aria-hidden="true" />
          </div>
          <div className="support-model__copy">
            <p>
              Big-tech Silicon Valley giants like Facebook and Google owe the lion&apos;s share of
              their profits to advertising, and the price of that &quot;free&quot; content is your
              attention, your data, and a constant nudge toward whatever the buyer wants you to feel.
            </p>
            <p>
              <strong>Canary Cry doesn&apos;t run that play.</strong> The show is built on producers:
              listeners who return value for the value they got. There are three currencies producers
              use to do that:
            </p>
          </div>
        </header>

        <div className="ttt-grid">
          <article className="ttt-card">
            <div className="ttt-card__head">
              <TimeGlyph className="ttt-card__glyph" />
              <h3>Time</h3>
            </div>
            <p>
              Show up. Bring a friend. Attend a meet-up. Submit a Speak Pipe call. Comment in the
              Discord. The community is the show.
            </p>
            <p className="ttt-card__cta">
              <Link to="/meet-ups/">Meet-ups →</Link>
            </p>
          </article>
          <article className="ttt-card">
            <div className="ttt-card__head">
              <TalentGlyph className="ttt-card__glyph" />
              <h3>Talent</h3>
            </div>
            <p>
              Make art. Edit clips. Translate. Code something useful. Design a flyer. The Producer
              Art Wall is a few clicks away, and there&apos;s room for whatever skill you&apos;ve
              got.
            </p>
            <p className="ttt-card__cta">
              <Link to="/artsubmission/">Submit your work →</Link>
            </p>
          </article>
          <article className="ttt-card">
            <div className="ttt-card__head">
              <TreasureGlyph className="ttt-card__glyph" />
              <h3>Treasure</h3>
            </div>
            <p>
              Patreon, PayPal, Stripe, Cage Rattler Coffee, the Supply Drop, the T-Shirt Council,
              crypto, snail mail. Producerships above <strong>$7.77 get read live on air</strong>.
            </p>
            <p className="ttt-card__cta">
              <a href="#monthly">Pick a tier →</a>
            </p>
          </article>
        </div>
      </Section>

      <Section alt id="one-time">
        <SupportHead eyebrow="Treasure" title="One-time gift" />
        <p style={{ maxWidth: "36rem" }}>
          Choose any amount, or pick a suggestion below. Producerships above <strong>$7.77</strong>{" "}
          have their accompanying note read live on air.
        </p>
        <Tiers>
          <Tier
            href="https://www.paypal.com/donate?hosted_button_id=ZRPPGHKR9TF6L"
            amount="$3.33 · $33.33 · $333"
            title={"Pockets\nfull of 3s"}
            cta="PayPal →"
          >
            Producers seem to love signaling to the Illuminati Overlords by producing in sets of 3s.
          </Tier>
          <Tier
            href="https://www.paypal.com/donate?hosted_button_id=JL8DL6FN9CDGL"
            variant="accent"
            amount="$11.11"
            title="Elevens"
            cta="PayPal →"
          >
            Are you seeing 11s everywhere you look? Maybe it&apos;s time to become an 11:11
            producer.
          </Tier>
          <Tier
            href="https://www.paypal.com/donate?hosted_button_id=4P66WSKQ9NBSY"
            amount="$7.77 · $77.77 · $777"
            title={"Pockets\nfull of 7s"}
            cta="PayPal →"
          >
            The perfect producership. A set of 7s, the Biblical number of perfection.
          </Tier>
          <Tier
            href="https://www.paypal.com/donate/?hosted_button_id=L39EGRV9YQJWN"
            variant="open"
            amount="Any amount"
            title="One-time gift"
            cta="PayPal →"
          >
            Set your own number. Notes above $7.77 are read on air.
          </Tier>
        </Tiers>
      </Section>

      <Section id="monthly">
        <SupportHead eyebrow="Treasure" title="Monthly producer" />
        <p style={{ maxWidth: "36rem" }}>
          Steady support keeps the lights on month after month. The right tier earns Roundtable
          Knighthood or Damehood faster than you&apos;d expect.
        </p>
        <Tiers>
          <Tier
            href="https://www.paypal.com/donate/?Z3JncnB0=&hosted_button_id=JL8DL6FN9CDGL"
            amount="$11.11 / month"
            title={"Eleven Eleven\nProducer"}
            cta="PayPal subscription →"
          >
            The classic recurring tier. Signaling, sustained.
          </Tier>
          <Tier
            href="https://www.paypal.com/webapps/billing/plans/subscribe?plan_id=P-9S867986SJ736822NME34SYI"
            variant="accent"
            amount="$33.33 / month"
            title="Illuminati handler producer"
            cta="PayPal subscription →"
          >
            Signal to the Overlords and reach <strong>Knighthood in 30 months</strong>. The fastest
            mid-tier path to the Roundtable.
          </Tier>
          <Tier
            href="https://www.paypal.com/webapps/billing/plans/subscribe?plan_id=P-3DG07689C2717291SME34YCI"
            variant="highlight"
            amount="$83.33 / month"
            title="One-year Knighthood"
            cta="PayPal subscription →"
          >
            Always wanted to be a Knight or Dame of the Canary Cry Roundtable? At $83.33/month, it
            only takes one year. A seat is reserved.
          </Tier>
        </Tiers>
        <p className="page-buttons page-buttons--center" style={{ marginTop: "var(--space-7)" }}>
          <ButtonLink href="https://www.patreon.com/ccnt" variant="ghost">
            Or subscribe via Patreon →
          </ButtonLink>
        </p>
      </Section>

      <Section alt id="executive">
        <SupportHead eyebrow="Per-episode tiers" title="Associate & Executive Producership" />
        <p style={{ maxWidth: "40rem" }}>
          The title of <strong>Associate Executive Producer</strong> is granted to producers who
          support the show <strong>$100+ for any single episode</strong>. The title of{" "}
          <strong>Executive Producer</strong> goes to the producer with the highest single-episode
          support above $100.
        </p>
        <Tiers two>
          <Tier
            href="https://www.paypal.com/donate/?Z3JncnB0=&hosted_button_id=FBGDFZ6TXVSDW"
            variant="accent"
            amount="$100+"
            title="Associate Producer"
            cta="PayPal →"
          >
            Titled for any single episode.
          </Tier>
          <Tier
            href="https://www.paypal.com/donate/?hosted_button_id=EM35LPN9GM2SW"
            variant="highlight"
            amount="$100+"
            title="Executive Producer"
            cta="PayPal →"
          >
            The highest contributor of the episode wins this seat.
          </Tier>
        </Tiers>
      </Section>

      <Section id="skills" className="dispatch">
        <div className="support-currency">
          <img
            className="support-currency__bird"
            src={asset("images/support-currency-cage.svg")}
            alt=""
            aria-hidden="true"
            width={435}
            height={360}
            loading="lazy"
            decoding="async"
          />
          <div className="support-currency__content">
            <span className="dispatch__eyebrow">Skills, talents, time</span>
            <div className="ep-wall__head">
              <h2 className="ep-wall__heading ep-wall__heading--no-rule">Money isn&apos;t the only currency</h2>
            </div>
            <p className="dispatch__text" style={{ maxWidth: "44rem" }}>
              Canary Cry News Talk grows and thrives thanks to the participation and skills of
              producers. Want to help out the show in ways that money can&apos;t buy (clip editing,
              art, transcripts, translation, code, design)? Reach out and tell us what you&apos;ve got.
            </p>
          </div>
          <Buttons>
            <ButtonLink
              href="https://docs.google.com/forms/d/e/1FAIpQLSfZ-Jv4t0zAmcWmeENve2V8i9FpmTTqG2CSuKd3SrkpdzQUiQ/viewform?usp=sf_link"
              newTab
              className="mission-hero__give"
            >
              Volunteer your skills →
            </ButtonLink>
            <ButtonLink href="/artsubmission/" variant="ghost">
              Submit producer art
            </ButtonLink>
          </Buttons>
        </div>
      </Section>

      <div className="support-closing-merge">
        <Section id="other-ways" className="support-other-ways">
          <WallHead title="Other Ways to Produce" />
          <div className="other-paths">
            {OTHER_PATHS.map((p) => (
              <SmartLink className="other-path" href={p.href} key={p.href}>
                <OtherWayMark icon={p.icon} />
                <span className="eyebrow">{p.eyebrow}</span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </SmartLink>
            ))}
          </div>
          <div className="other-paths">
            <div className="other-path other-path--info">
              <OtherWayMark icon="crypto" linked={false} />
              <span className="eyebrow">Anonymous, no fees</span>
              <h3>Cryptocurrency</h3>
              <p>
                Consider yourself a Crypto Chad? Crypto producerships arrive anonymously. Please
                email for show credit.
              </p>
              <p>
                <a href="mailto:canarycryradio@protonmail.com">
                  Email for wallets &amp; show credit →
                </a>
              </p>
            </div>
            <SmartLink className="other-path" href="https://donate.stripe.com/aEU8y7fDw3PCfhC4gh">
              <OtherWayMark icon="card" linked={false} />
              <span className="eyebrow">Card · no PayPal</span>
              <h3>Stripe direct (V4V)</h3>
              <p>
                One-time gift via Stripe checkout (for producers who&apos;d rather skip PayPal
                entirely). Set your own amount and pay by credit or debit card. Notes above $7.77
                are read live on air.
              </p>
              <span className="other-path__cta">Give via Stripe →</span>
            </SmartLink>
            <div className="other-path other-path--info">
              <OtherWayMark icon="mail" linked={false} />
              <span className="eyebrow">Snail mail</span>
              <h3>Cash, check, or postcard</h3>
              <address>
                Canary Cry Radio (or News Talk)
                <br />
                P.O. BOX 1026
                <br />
                Bonsall, CA 92003
              </address>
              <p className="muted">
                Checks to &quot;Gonzo Shimura&quot;. New mailing address coming.
              </p>
            </div>
          </div>
        </Section>

        <Section id="thanks" className="hero-bottom-glow">
          <div className="ep-wall__head">
            <h2 className="ep-wall__heading">
              <span className="support-thanks__line">Thank you for keeping</span>{" "}
              <span className="support-thanks__line">
                the <span className="support-closing__accent">canary singing</span>
              </span>
            </h2>
          </div>
          <p className="support-thanks__text">
            Every producer, at every tier, is the reason this show exists outside the cage of
            corporate media. <strong>Soli Deo Gloria</strong>.
          </p>
        </Section>
      </div>
    </article>
  );
}
