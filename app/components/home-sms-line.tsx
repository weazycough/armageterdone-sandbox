// home-sms-line.tsx — SMS opt-in line under the home hero.

import type * as React from "react";
import { CcCanaryMark } from "./cc-wordmark";

export const SMS_HREF = "sms:+18777403226?body=CANARY";
export const SMS_LABEL = "Text the word CANARY to 877-740-3226 for live show updates";

export function HomeSmsLine({ compact = false }: { compact?: boolean }): React.ReactNode {
  return (
    <div className={compact ? "home-sms home-sms--compact" : "home-sms"}>
      <div className="home-sms__link">
        <span className="home-sms__text">
          {/* Groups are display: contents on desktop; on phones each is one row. */}
          <span className="home-sms__group">
            <span className="home-sms__plain">Text the word</span>
            <CcCanaryMark className="home-sms__canary" />
            <span className="sr-only">CANARY</span>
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
      </div>
    </div>
  );
}
