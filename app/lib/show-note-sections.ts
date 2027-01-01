// Group sanitized show notes for native, closed-by-default disclosures.
// Feed HTML is left unchanged; this only changes how episode pages render it.

export interface ShowNoteSection {
  title: string;
  html: string;
}

export interface GroupedShowNotes {
  intro: string;
  sections: ShowNoteSection[];
}

interface Block {
  html: string;
  text: string;
  tag: string;
  heading: boolean;
}

const VOID_TAGS = new Set(["br", "hr", "img", "input", "meta", "link"]);
const BLOCK_TAGS = new Set(["div", "p", "ul", "ol", "h2", "h3", "h4", "h5", "h6", "blockquote", "hr"]);

function decodeText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function splitBlocks(html: string): Block[] {
  const tokens = html.match(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g) ?? [];
  const blocks: Block[] = [];
  let depth = 0;
  let start = -1;
  let cursor = 0;
  let looseStart = 0;
  const loose = (end: number) => {
    const part = html.slice(looseStart, end);
    if (decodeText(part) !== "") blocks.push({ html: part, text: decodeText(part), tag: "", heading: false });
  };
  for (const token of tokens) {
    const offset = cursor;
    cursor += token.length;
    const match = /^<\/?([a-z][\w-]*)\b/i.exec(token);
    if (match === null) continue;
    const tag = match[1]!.toLowerCase();
    const closing = token.startsWith("</");
    if (VOID_TAGS.has(tag) || token.startsWith("<!")) {
      if (depth === 0 && tag === "hr") {
        loose(offset);
        blocks.push({ html: token, text: "", tag, heading: false });
        looseStart = cursor;
      }
      continue;
    }
    if (!closing) {
      if (depth === 0 && BLOCK_TAGS.has(tag)) {
        loose(offset);
        start = offset;
      }
      depth++;
    } else {
      depth--;
      if (depth === 0 && start >= 0) {
        const part = html.slice(start, cursor);
        const open = /^<([a-z][\w-]*)\b/i.exec(part)?.[1]?.toLowerCase() ?? "";
        blocks.push({
          html: part,
          text: decodeText(part),
          tag: open,
          heading: /^h[2-6]$/.test(open) || /<(?:strong|b|u|h[2-6])\b/i.test(part),
        });
        start = -1;
        looseStart = cursor;
      }
    }
  }
  if (depth === 0) loose(html.length);
  // Unwrap containers holding several note blocks, including partially
  // wrapped feed entries, while keeping lists and ordinary paragraphs intact.
  return blocks.flatMap((block) => {
    if (!/^<(?:div|blockquote)\b/i.test(block.html)) return [block];
    const inner = block.html.replace(/^<[^>]*>/, "").replace(/<\/[^>]*>\s*$/, "");
    if (!/<(?:div|p|h[2-6]|ul|ol)\b/i.test(inner)) return [block];
    const children = splitBlocks(inner);
    return children.length > 1 ? children : [block];
  });
}

const TIME = /\b\d{1,2}:\d{2}(?::\d{2})?\b/;
const PRODUCER_START =
  /^(?:this episode was produced by|episode\s+\d+\s+was produced by|executive producers?|associate producers?|producers?(?:\s+of\s+(?:treasure|time|talent|art)|\s+(?:for|of)\s+(?:ep(?:isode)?\.?\s*)?\d[\d\s./-]*|\s+ep\.?\s*\d[\d\s./-]*)?)\s*[:.…]*$/i;
const PRODUCER_SUB =
  /^(?:clip producers?|timestampers?|timestamps?|audio production.*|art production.*|content production.*|art|jingles?|micro[ -]?fictions?|speakpipe|canarycry\.(?:art|report) submissions|social media doers|crypto)\s*:?$/i;
const TIMESTAMP_HEADING =
  /^(?:show\s*notes?\s*[/?]?\s*timestamps?|show\s*notes?|timestamps?|chapters?|chapter timestamps?)\s*:?$/i;
const LINKS_HEADING =
  /^(?:additional stories(?: we didn't get to)?|additional links|more links|links|sources|resources|(?:primary|supplementary) (?:academic )?resources|primary islamic texts and commentary)\s*:?$/i;
const TRANSCRIPT_HEADING = /^transcripts?\s*:?$/i;

function category(block: Block): string | null {
  const text = block.text.replace(/[’]/g, "'");
  if (TRANSCRIPT_HEADING.test(text)) return "Transcript";
  if (LINKS_HEADING.test(text) && (block.heading || /^h[2-6]$/.test(block.tag))) return "Links and sources";
  if (TIME.test(text)) return null;
  if (PRODUCER_START.test(text) && (block.heading || /^producers?\b/i.test(text))) return "Producers";
  if (TIMESTAMP_HEADING.test(text) && !/^show notes\s*:/i.test(text)) return "Timestamps";
  return null;
}

function producerContinuation(block: Block): boolean {
  return block.heading && PRODUCER_SUB.test(block.text) && !TIME.test(block.text);
}

function hasTimes(blocks: Block[]): boolean {
  return blocks.some((b) => TIME.test(b.text));
}

export function groupShowNotes(html: string): GroupedShowNotes {
  const blocks = splitBlocks(html);
  const markers = blocks.map(category);
  if (!markers.some((marker) => marker !== null)) return { intro: html, sections: [] };

  const intro: string[] = [];
  const sections: ShowNoteSection[] = [];
  let current: ShowNoteSection | undefined;
  let inProducers = false;
  let started = false;

  const append = (title: string, part: string) => {
    const previous = sections.at(-1);
    if (previous?.title === title) {
      previous.html += part;
      current = previous;
    } else {
      current = { title, html: part };
      sections.push(current);
    }
  };

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    const marker = markers[i] ?? null;
    if (marker !== null) {
      // "Timestamps:" followed by names is a producer credit, not a rundown.
      if (marker === "Timestamps" && inProducers && /^timestamps?\s*:?$/i.test(block.text)) {
        const next = blocks.slice(i + 1, i + 4);
        if (!next.some((b) => TIME.test(b.text))) {
          append("Producers", block.html);
          continue;
        }
      }
      started = true;
      inProducers = marker === "Producers";
      append(marker, block.html);
      continue;
    }
    if (!started) {
      intro.push(block.html);
      continue;
    }
    if (inProducers) {
      if (producerContinuation(block)) {
        append("Producers", block.html);
        continue;
      }
      // Names and short credit lines stay with the producer list. A topic
      // heading, story link, or timestamp marks the beginning of the rundown.
      const credit =
        /^(?:timestampers?|links?)\s*:/i.test(block.text) ||
        /giveaway/i.test(block.text) ||
        (!/<a\b/i.test(block.html) &&
          !TIME.test(block.text) &&
          (block.text.length < 180 || current?.title === "Producers") &&
          !/^(?:intro|lead|outro|end)\b/i.test(block.text) &&
          !(block.text.replace(/[^a-z]/gi, "").length > 0 && (block.text.match(/[A-Z]/g) ?? []).length / block.text.replace(/[^a-z]/gi, "").length >= 0.7 && block.text.length < 65));
      if (credit) {
        append("Producers", block.html);
        continue;
      }
      inProducers = false;
      const rest = blocks.slice(i);
      const next = markers.slice(i + 1).findIndex((m) => m !== null);
      const beforeNext = next < 0 ? rest : rest.slice(0, next + 1);
      append(hasTimes(beforeNext) ? "Timestamps" : "Show notes", block.html);
      continue;
    }
    append(current?.title ?? "Show notes", block.html);
  }
  let visibleIntro = intro.join("");
  // Older notes put the timestamped rundown before the producer credits,
  // without a separate section heading. Keep the opening links visible,
  // but put that rundown in its own disclosure.
  if (sections.length > 0) {
    const introBlocks = splitBlocks(visibleIntro);
    const timed = introBlocks.filter((b) => TIME.test(b.text)).length;
    if (timed >= 2) {
      const start = introBlocks.findIndex(
        (b, i) =>
          i > 0 &&
          (/^lead\b/i.test(b.text) ||
            (TIME.test(b.text) && b.text.length < 140) ||
            (b.heading && b.text.length < 100 && introBlocks.slice(i + 1).some((n) => TIME.test(n.text)))),
      );
      if (start > 0) {
        const rundown = introBlocks.slice(start).map((b) => b.html).join("");
        visibleIntro = introBlocks.slice(0, start).map((b) => b.html).join("");
        sections.unshift({ title: "Timestamps", html: rundown });
      }
    }
  }
  return { intro: visibleIntro, sections };
}
