// newsletter-dispatch.tsx — the newsletter signup band (preview only).
// Home keeps the original art-left layout. Search passes variant="search"
// for the flipped, copy-first treatment.

import type * as React from "react";
import { TextField } from "react-aria-components";
import { asset } from "../lib/asset";
import { PreviewForm } from "./preview-form";
import { Input } from "./ui/input";

type NewsletterDispatchProps = {
  variant?: "search";
};

export function NewsletterDispatch({ variant }: NewsletterDispatchProps = {}): React.ReactNode {
  const isSearch = variant === "search";
  const art = (
    <div className="dispatch__art dispatch__art--hosts">
      <img
        src={asset("images/newsletter-hosts.webp")}
        alt="Sketch portraits of hosts basiL and gonZ"
        width="1100"
        height="638"
        loading="lazy"
      />
    </div>
  );
  const copy = (
    <div className="dispatch__copy">
      <span className="dispatch__eyebrow">Canary Cry Newsletter</span>
      <h2 className="dispatch__heading ep-wall__heading--no-rule">Straight to your inbox</h2>
      <p className="dispatch__text">
        New episode notes, deeper-cut research, and dispatches from the news cycle worth your
        attention. No spam, unsubscribe any time.
      </p>
      <PreviewForm>
        <div className="dispatch__form">
          <TextField aria-label="Email address" type="email" className="dispatch__field">
            <Input placeholder="you@email.com" className="dispatch__input" />
          </TextField>
          <button className="dispatch__btn" type="submit">
            Subscribe
          </button>
        </div>
      </PreviewForm>
    </div>
  );
  return (
    <section
      className={isSearch ? "dispatch dispatch--search" : "dispatch"}
      {...(isSearch ? {} : { id: "newsletter" })}
      aria-label="Canary Cry newsletter"
    >
      <div className="dispatch__strip" aria-hidden="true" />
      <div className="container dispatch__inner">
        {isSearch ? (
          <>
            {copy}
            {art}
          </>
        ) : (
          <>
            {art}
            {copy}
          </>
        )}
      </div>
    </section>
  );
}
