// Fit each wrapped phone section title's underline to its widest rendered line.

import { useLayoutEffect } from "react";

const SHARED_TITLES =
  "main h2:not(.mission-hero__v4v-heading, .shows-v4v__heading, .support-model__heading, .search-hit__title, .art-ribbon__title, .ep-wall__heading--no-rule, .ww3-team *, .episode-notes .prose *, dialog *)";
const PROPERTY = "--section-title-rule";

export function SectionTitleRules(): null {
  useLayoutEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    const media = window.matchMedia("(max-width: 767px)");
    let frame = 0;
    let active = true;
    const touched = new Set<HTMLElement>();
    const observed = new Set<Element>();

    const clear = (heading: HTMLElement) => {
      if (heading.style.getPropertyValue(PROPERTY)) heading.style.removeProperty(PROPERTY);
      touched.delete(heading);
    };

    const measure = (heading: HTMLElement) => {
      const box = heading.getBoundingClientRect();
      const fontSize = parseFloat(getComputedStyle(heading).fontSize);
      // Line height is 1; the underline adds only a few pixels below the text.
      if (box.width === 0 || box.height === 0 || box.height < fontSize * 1.5) {
        clear(heading);
        return;
      }

      let right = -Infinity;
      const centered = getComputedStyle(heading).textAlign === "center";
      const lines: { left: number; right: number; middle: number }[] = [];
      const record = (rect: DOMRect) => {
        const middle = (rect.top + rect.bottom) / 2;
        const line = lines.find((item) => Math.abs(item.middle - middle) < fontSize / 2);
        if (line) {
          line.left = Math.min(line.left, rect.left);
          line.right = Math.max(line.right, rect.right);
        } else {
          lines.push({ left: rect.left, right: rect.right, middle });
        }
      };
      const range = document.createRange();
      const walker = document.createTreeWalker(
        heading,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      );
      let node = walker.nextNode();
      while (node) {
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent ?? "";
          const start = text.length - text.trimStart().length;
          const end = text.trimEnd().length;
          if (end > start) {
            range.setStart(node, start);
            range.setEnd(node, end);
            for (const rect of range.getClientRects()) {
              if (rect.width > 0 && rect.height > 0) {
                right = Math.max(right, rect.right);
                if (centered) record(rect);
              }
            }
          }
        } else if (
          node instanceof Element &&
          (node.tagName.toLowerCase() === "svg" || node.tagName === "IMG")
        ) {
          const rect = node.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            right = Math.max(right, rect.right);
            if (centered) record(rect);
          }
        }
        node = walker.nextNode();
      }

      if (!Number.isFinite(right) || right <= box.left) {
        clear(heading);
        return;
      }
      const measured = centered
        ? Math.max(...lines.map((line) => line.right - line.left))
        : right - box.left;
      const width = Math.min(box.width, measured);
      const value = width.toFixed(2) + "px";
      if (heading.style.getPropertyValue(PROPERTY) !== value) {
        heading.style.setProperty(PROPERTY, value);
      }
      touched.add(heading);
    };

    const resize = new ResizeObserver(() => schedule());

    const update = () => {
      frame = 0;
      if (!active) return;
      const headings = media.matches
        ? [...main.querySelectorAll<HTMLElement>(SHARED_TITLES.replace(/^main /, ""))]
        : [];
      const current = new Set(headings);
      for (const heading of touched) {
        if (!current.has(heading) || !heading.isConnected) clear(heading);
      }

      const targets = new Set<Element>(media.matches ? [main] : []);
      for (const heading of headings) {
        targets.add(heading);
        if (heading.parentElement) targets.add(heading.parentElement);
      }
      for (const target of observed) {
        if (!targets.has(target)) {
          resize.unobserve(target);
          observed.delete(target);
        }
      }
      for (const target of targets) {
        if (!observed.has(target)) {
          resize.observe(target);
          observed.add(target);
        }
      }
      for (const heading of headings) measure(heading);
    };

    function schedule() {
      if (active && frame === 0) frame = window.requestAnimationFrame(update);
    }

    const mutations = new MutationObserver(schedule);
    mutations.observe(main, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "open"],
    });
    media.addEventListener("change", update);
    window.addEventListener("resize", schedule);
    document.fonts.addEventListener("loadingdone", schedule);
    void document.fonts.ready.then(schedule);
    update();

    return () => {
      active = false;
      if (frame) window.cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      media.removeEventListener("change", update);
      window.removeEventListener("resize", schedule);
      document.fonts.removeEventListener("loadingdone", schedule);
      for (const heading of touched) clear(heading);
    };
  }, []);

  return null;
}
