// home-sms-line.tsx — SMS opt-in line that splits the home hero's bottom border.

import type * as React from "react";
import { CcCanaryMark } from "./cc-wordmark";

const SMS_HREF = "sms:+18777403226?body=CANARY";
const SMS_LABEL = "Text the word CANARY to 877-740-3226 for live show updates";

export function HomeSmsLine(): React.ReactNode {
  return (
    <div className="home-sms">
      <span className="home-sms__rule" aria-hidden="true" />
      <a className="home-sms__link" href={SMS_HREF} aria-label={SMS_LABEL}>
        <span className="home-sms__text" aria-hidden="true">
          {/* Groups are display: contents on desktop; on phones each is one row. */}
          <span className="home-sms__group">
            <span className="home-sms__plain">Text the word</span>
            <CcCanaryMark className="home-sms__canary" />
          </span>
          <span className="home-sms__group">
            <span className="home-sms__plain">to</span>
            <span className="home-sms__number-wrap">
              <span className="home-sms__number">877-740-3226</span>
            </span>
          </span>
          <span className="home-sms__group">
            <span className="home-sms__plain">for live show updates</span>
          </span>
        </span>
      </a>
      <span className="home-sms__rule" aria-hidden="true" />
    </div>
  );
}
