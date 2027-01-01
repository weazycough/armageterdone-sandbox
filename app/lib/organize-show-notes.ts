// Organize sanitized episode notes at render time. The stored feed is unchanged.
import {
  element,
  isRawNoteUrl,
  linkifyNodes,
  nodeText,
  parseNotes,
  serializeNotes,
  textNode,
  type NoteNode,
} from "./show-note-links.ts";
import type { GroupedShowNotes } from "./show-note-sections.ts";

type Category = "intro" | "Producers" | "Timestamps" | "Links and sources" | "Transcript" | "More";

interface Line {
  nodes: NoteNode[];
  text: string;
  kind: string;
  bold: boolean;
  section: Category;
  removed: boolean;
  ordinal?: number;
  label?: string;
  annotation?: string;
  group?: string;
  citations?: Line[];
}

const BLOCKS = new Set(["div", "p", "ul", "ol", "li", "h2", "h3", "h4", "h5", "h6", "blockquote"]);

function anchors(nodes: NoteNode[]): NoteNode[] {
  return nodes.flatMap((n) => (n.tag === "a" ? [n] : anchors(n.children)));
}

function slice(nodes: NoteNode[], start: number, end = Infinity): NoteNode[] {
  let pos = 0;
  const walk = (items: NoteNode[]): NoteNode[] => {
    const out: NoteNode[] = [];
    for (const n of items) {
      if (n.tag === "") {
        const a = pos;
        pos += n.text.length;
        const from = Math.max(start, a);
        const to = Math.min(end, pos);
        if (from < to) out.push(textNode(n.text.slice(from - a, to - a)));
      } else {
        const children = walk(n.children);
        if (children.length > 0) out.push({ ...n, children });
      }
    }
    return out;
  };
  return walk(nodes);
}

function trim(nodes: NoteNode[]): NoteNode[] {
  const t = nodeText(nodes);
  const start = t.length - t.trimStart().length;
  const end = t.trimEnd().length;
  return start >= end ? [] : slice(nodes, start, end);
}

// Feeds often split one article link into several adjacent anchors.
function mergeAnchors(nodes: NoteNode[]): NoteNode[] {
  const out: NoteNode[] = [];
  for (const node of nodes) {
    const n = node.tag === "" ? node : { ...node, children: mergeAnchors(node.children) };
    if (n.tag === "a") {
      let j = out.length - 1;
      while (j >= 0 && out[j]!.tag === "" && out[j]!.text.trim() === "") j--;
      const prev = out[j];
      if (prev?.tag === "a" && prev.attrs["href"] === n.attrs["href"]) {
        const between = out.splice(j + 1);
        prev.children.push(...between, ...n.children);
        continue;
      }
    }
    out.push(n);
  }
  return out;
}

function normalize(nodes: NoteNode[]): NoteNode[] {
  let space = true;
  const walk = (items: NoteNode[]): NoteNode[] =>
    items.map((n) => {
      if (n.tag !== "") return { ...n, children: walk(n.children) };
      let text = n.text.replace(/\s+/g, " ");
      if (space) text = text.trimStart();
      if (text.length > 0) space = text.endsWith(" ");
      return textNode(text);
    });
  return trim(walk(nodes));
}

function allBold(nodes: NoteNode[], inherited = false): boolean {
  let any = false;
  const walk = (items: NoteNode[], bold: boolean): boolean =>
    items.every((n) => {
      if (n.tag === "") {
        if (!n.text.trim()) return true;
        any = true;
        return bold;
      }
      return walk(
        n.children,
        bold || ["strong", "b", "u", "h2", "h3", "h4", "h5", "h6"].includes(n.tag),
      );
    });
  return walk(nodes, inherited) && any;
}

function flatten(html: string): Line[] {
  const lines: Line[] = [];
  let current: NoteNode[] = [];
  let wrappers: NoteNode[] = [];
  let copies: (NoteNode | undefined)[] = [];
  let blocks: string[] = [];
  const lists: { tag: string; count: number }[] = [];
  let ordinal: number | undefined;

  const destination = (): NoteNode[] => {
    let dest = current;
    for (let i = 0; i < wrappers.length; i++) {
      let copy = copies[i];
      if (!copy) {
        const w = wrappers[i]!;
        copy = element(w.tag, { ...w.attrs });
        copies[i] = copy;
        dest.push(copy);
      }
      dest = copy.children;
    }
    return dest;
  };

  const flush = () => {
    if (nodeText(current).trim()) {
      const kind = blocks.at(-1) ?? "div";
      const bold = /^h[2-6]$/.test(kind) || allBold(current);
      const nodes = normalize(linkifyNodes(mergeAnchors(current)));
      // Also join links that were split between an existing anchor and text.
      const merged = normalize(mergeAnchors(nodes));
      lines.push({
        nodes: merged,
        text: nodeText(merged),
        kind,
        bold,
        section: "intro",
        removed: false,
        ...(ordinal === undefined ? {} : { ordinal }),
      });
      ordinal = undefined;
    }
    current = [];
    copies = [];
  };

  const walk = (node: NoteNode) => {
    if (node.tag === "") {
      destination().push(textNode(node.text));
      return;
    }
    if (node.tag === "br") {
      flush();
      return;
    }
    if (node.tag === "hr") {
      flush();
      lines.push({ nodes: [], text: "", kind: "hr", bold: false, section: "intro", removed: true });
      return;
    }
    if (BLOCKS.has(node.tag)) {
      flush();
      blocks.push(node.tag);
      if (node.tag === "ul" || node.tag === "ol") lists.push({ tag: node.tag, count: 0 });
      if (node.tag === "li") {
        const list = lists.at(-1);
        if (list) {
          list.count++;
          if (list.tag === "ol") ordinal = list.count;
        }
      }
      node.children.forEach(walk);
      flush();
      if (node.tag === "ul" || node.tag === "ol") lists.pop();
      blocks.pop();
      return;
    }
    wrappers.push(node);
    copies.length = wrappers.length;
    copies[wrappers.length - 1] = undefined;
    node.children.forEach(walk);
    wrappers.pop();
    copies.length = wrappers.length;
  };
  parseNotes(html).children.forEach(walk);
  flush();
  return lines;
}

function tagline(text: string): boolean {
  const t = text.trim();
  if (t.length > 220) return false;
  return (
    (/^(?:(?:canary\s*cry(?:\s+(?:news\s*talk|radio|fly\s*by))?|ccnt|ccr|fly\s*by)\b.*?)?recorded\s+live\s+(?:to|on)\b.*$/i.test(
      t,
    ) &&
      /^(?:canary|ccnt|ccr|fly\s*by|recorded)/i.test(t)) ||
    /^(?:a podcast that\s+)?deconstruct(?:ing|s)\b.*\bfrom a biblical worldview[.!]?$/i.test(t) ||
    /^declaring jesus as lord amidst the fifth[ -]generation war[.!]?$/i.test(t)
  );
}

const T = "\\d{1,2}:\\d{2}(?::\\d{2})?(?::\\d{2})?";
const PART = T + "(?:\\s*[VP](?![A-Za-z]))?";
const TIMES = PART + "(?:\\s*\\/\\s*" + PART + ")*";
const LEADING_TIME = new RegExp("^\\[?(" + TIMES + ")\\]?(?:\\s*[-–—:|]+\\s*|\\s+|$)(.*)$", "i");
const TRAILING_TIME = new RegExp("^(.*?\\S)\\s*[\\[(]?(" + TIMES + ")[\\])]?$", "i");
const BIBLE =
  /(?:^|\s)(?:genesis|exodus|leviticus|numbers|deuteronomy|joshua|judges|ruth|samuel|kings|chronicles|ezra|nehemiah|esther|job|psalms?|proverbs|ecclesiastes|isaiah|jeremiah|lamentations|ezekiel|daniel|hosea|joel|amos|obadiah|jonah|micah|nahum|habakkuk|zephaniah|haggai|zechariah|malachi|matthew|mark|luke|john|acts|romans|corinthians|galatians|ephesians|philippians|colossians|thessalonians|timothy|titus|philemon|hebrews|james|peter|jude|revelation|rev\.?)\s*$/i;

interface Timestamp {
  time: string;
  topic: NoteNode[];
}

function timestamp(line: Line): Timestamp | null {
  const text = line.text;
  if (text.length > 180 || !/\d:\d{2}/.test(text)) return null;
  if (/^(?:podcast\b.*\bT\s*[-–—]|T\s*[-–—])/i.test(text)) return null;
  const links = anchors(line.nodes);
  if (links.some((a) => /\d:\d{2}/.test(nodeText(a)))) return null;

  const leading = LEADING_TIME.exec(text);
  if (leading) {
    const topic = leading[2] ?? "";
    if (/^[–—-]\s*\d/.test(topic)) return null;
    const start = topic ? text.length - topic.length : text.length;
    return { time: leading[1]!, topic: trim(slice(line.nodes, start)) };
  }
  const trailing = TRAILING_TIME.exec(text);
  if (trailing) {
    const rawTopic = trailing[1]!;
    const topic = rawTopic.replace(/[\s–—:|/-]+$/, "").trim();
    if (!topic || BIBLE.test(topic)) return null;
    if (
      /\b(?:at|from|until|since|around|by|between|to|recorded live)\s*$/i.test(topic) &&
      !line.bold
    )
      return null;
    // An unmatched opening parenthesis may belong to the timestamp.
    const cleanTopic =
      topic.endsWith("(") || rawTopic.endsWith("(") ? topic.replace(/\($/, "").trim() : topic;
    if (/\b(?:am|pm)\b$/i.test(text)) return null;
    return { time: trailing[2]!, topic: trim(slice(line.nodes, 0, cleanTopic.length)) };
  }
  return null;
}

const cleanHeading = (s: string) =>
  s
    .replace(/[’]/g, "'")
    .replace(/\s*[:.…]+$/u, "")
    .trim();

const PRODUCER =
  /^(?:this episode was produced by|(?:episode\s*)?#?\d*\s*was produced by|(?:ass(?:istant|oc(?:iate)?)?\.?\s*)?(?:exec(?:utive)?\.?\s*)?producers?(?:\s+of\s+(?:treasure|time|talent|art|microfiction)(?:\s*\([^)]*\))?|\s*(?:for\s*)?(?:ep(?:isode)?\.?\s*)?#?\d[\d\s./-]*)?|producer's(?:\s*ep(?:isode)?\.?)?\s*\d+|(?:time|clip|paypal)\s+producers?|patreon producer(?:\s+cc(?:nt|r))?|cryptocurrency producer)$/i;

const CREDIT =
  /^(?:time\s*stapers?|time\s*stampers?|timestapers?|timstampers?|audio production|art production|content production(?:\s*\([^)]*\))?|art|visual art|audio jingles|jingles?|micro[ -]?fictions?|speakpipe!?|canarycry\.(?:art|report)\s+submissions|social media doers|crypto|reminders?|links? help|clippy team|top streakers!?)(?:\s*[:.…].*)?$/i;

const TIMESTAMP_HEADING =
  /^(?:show\s*notes?\s*[/&?]?\s*timestamps?|show\s*notes?|show\s*note\s*\/\s*timestamps?|timestamps?|chapters?|chapter timestamps?)$/i;
const LINKS_HEADING =
  /^(?:(?:a)?dditional stories(?: we didn't get to)?|additional links|more links|more sources|links|sources|resources|(?:primary|supplementary|supplemental) (?:academic )?resources|(?:primary|secondary) (?:sources|resources)|primary islamic texts and commentary|past ccnt episodes clipped for ccr\s*\d+)$/i;

function isProducer(line: Line): boolean {
  const t = cleanHeading(line.text);
  return (
    PRODUCER.test(t) ||
    /^(?:this episode|episode\s+\d+)\s+was produced by$/i.test(t) ||
    (/^producers?\s+(?:for|of)\s+(?:ep(?:isode)?\.?\s*)?\d/i.test(t) && t.length < 45)
  );
}

function isCredit(line: Line): boolean {
  const t = line.text;
  return (
    isProducer(line) ||
    CREDIT.test(t) ||
    /^(?:links|timestampers?|reminders)\s*:/i.test(t) ||
    /giveaway/i.test(t)
  );
}

function upper(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  return (
    letters.length >= 3 &&
    text.length <= 100 &&
    letters.filter((c) => c === c.toUpperCase() && c !== c.toLowerCase()).length / letters.length >=
      0.75
  );
}

function heading(line: Line): boolean {
  return (
    line.text.length <= 120 &&
    (/^h[2-6]$/.test(line.kind) || line.bold || upper(line.text) || line.text.endsWith(":"))
  );
}

const MARK = "\uE000";
const BULLET = /^[\s→➤►▶•●◦▪‣\-–—]+/u;

function masked(nodes: NoteNode[]): string {
  return nodes
    .map((n) => (n.tag === "a" ? MARK : n.tag === "" ? n.text : masked(n.children)))
    .join("");
}

function onlyLinks(value: string): boolean {
  let s = value.replace(BULLET, "");
  // Short parenthetical citations, possibly containing further archive links.
  s = s.replace(/\(([^()]*)\)/g, (all, inner: string) => {
    if (inner.length <= 100) return " ";
    return all;
  });
  s = s.replaceAll(MARK, "");
  return /^[\s,;|/&.:><\-–—()[\]!]*$/u.test(s);
}

function linkEntry(line: Line): boolean {
  const links = anchors(line.nodes);
  if (links.length === 0 || isProducer(line)) return false;
  const m = masked(line.nodes).replace(BULLET, "").trim();
  if (onlyLinks(m)) return true;
  const first = m.indexOf(MARK);
  const prefix = m.slice(0, first).trim();
  const rest = m.slice(first);
  if (prefix && onlyLinks(rest)) {
    if (prefix.length <= 75 && /(?:[:=→>►]|[-–—])\s*>?$/u.test(prefix)) {
      const words = prefix.split(/\s+/);
      if (words.length <= 10 && !/[!?]\s/.test(prefix)) return true;
    }
    if (
      /^(?:join(?: the| our)?|click here(?: to)?.*|check out|visit|watch|listen(?: on)?|download|read(?: more)?(?: at| on)?)$/i.test(
        prefix,
      ) &&
      prefix.length < 70
    )
      return true;
  }
  // A short annotation after a descriptive or raw link, e.g. "Article - MIT".
  const suffix = m.slice(m.lastIndexOf(MARK) + 1).trim();
  if (first === 0 && /^(?:[-–—|]\s*)[^.!?]{1,50}$/.test(suffix) && suffix.length > 2) return true;

  // Source entries such as "Clip: [title] CENTCOM (X)".
  if (
    /^(?:clip|clips|article|source|resource|read|watch)\s*:/i.test(prefix) &&
    rest
      .replace(/\(([^()]*)\)/g, "")
      .replaceAll(MARK, "")
      .trim()
      .split(/\s+/).length <= 3 &&
    !/[.!?]\s/.test(rest.replace(/\(([^()]*)\)/g, ""))
  )
    return true;
  if (/^\d+[.)]\s+/.test(prefix) && /^\d+[.)]$/.test(prefix) && onlyLinks(rest)) return true;

  // Multiple source links joined by commas or "and", with only citations around them.
  if (links.length > 1) {
    const reduced = m
      .replace(/\(([^()]*)\)/g, " ")
      .replaceAll(MARK, " ")
      .replace(/\b(?:and|or)\b/gi, " ");
    if (/^[\s,;|/&.:><\-–—]*$/u.test(reduced)) return true;
  }
  return false;
}

function genericLinks(text: string): boolean {
  return /^(?:links|sources|resources)$/i.test(cleanHeading(text));
}

function urlKey(href: string): string {
  try {
    return new URL(href).href;
  } catch {
    return href;
  }
}

function stripBullet(nodes: NoteNode[]): NoteNode[] {
  const t = nodeText(nodes);
  const m = BULLET.exec(t);
  return m ? trim(slice(nodes, m[0].length)) : trim(nodes);
}

function plainNodes(nodes: NoteNode[]): NoteNode[] {
  // Normalize prominent feed formatting inside lists while preserving links,
  // italics and crossed-out text.
  return nodes.flatMap((n) => {
    if (n.tag === "strong" || n.tag === "b" || n.tag === "u" || n.tag === "span")
      return plainNodes(n.children);
    if (n.tag === "") return [n];
    return [{ ...n, children: plainNodes(n.children) }];
  });
}

function classify(lines: Line[]): void {
  let state: Category = "intro";
  let boundary = false;
  const real = (from: number, count = 8) =>
    lines
      .slice(from)
      .filter((l) => l.kind !== "hr")
      .slice(0, count);
  const upcoming = (from: number): Category => {
    for (const l of lines.slice(from)) {
      if (l.kind === "hr") continue;
      if (
        isProducer(l) ||
        LINKS_HEADING.test(cleanHeading(l.text)) ||
        /^transcripts?$/i.test(cleanHeading(l.text))
      )
        break;
      if (timestamp(l) || TIMESTAMP_HEADING.test(cleanHeading(l.text))) return "Timestamps";
    }
    return "More";
  };

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.kind === "hr") {
      boundary = true;
      continue;
    }
    const t = cleanHeading(l.text);
    const time = timestamp(l);
    const isLink = linkEntry(l);

    if (/^transcripts?$/i.test(t)) {
      state = "Transcript";
    } else if (isProducer(l) && !time) {
      state = "Producers";
    } else if (LINKS_HEADING.test(t) && !isLink) {
      if (
        !(
          state === "Producers" &&
          /^links?$/i.test(t) &&
          !boundary &&
          !upcoming(i + 1).includes("Links") &&
          real(i + 1, 1).every((n) => !anchors(n.nodes).length)
        )
      ) {
        state = "Links and sources";
      }
    } else if (TIMESTAMP_HEADING.test(t)) {
      if (state === "Producers" && /^timestamps?$/i.test(t) && upcoming(i + 1) !== "Timestamps") {
        // A credit for the people who made timestamps.
      } else if (/^show\s*notes?$/i.test(t)) {
        const next = upcoming(i + 1);
        // Generic "show notes" headings can introduce a rundown or an essay.
        if (l.bold || upper(l.text) || next === "Timestamps") state = next;
      } else {
        state = "Timestamps";
      }
    } else if (time && state !== "Transcript") {
      state = "Timestamps";
    } else if (state === "Producers") {
      let continues = false;
      for (const next of lines.slice(i + 1)) {
        if (next.kind === "hr" && boundary) break;
        if (timestamp(next)) break;
        const nt = cleanHeading(next.text);
        if (TIMESTAMP_HEADING.test(nt) && !/^timestamps?$/i.test(nt)) break;
        if (isCredit(next)) {
          continues = true;
          break;
        }
        if (LINKS_HEADING.test(nt)) break;
      }
      if (isCredit(l) || continues) {
        // Credits, including long lists of names and microfiction, stay together.
      } else if (
        /^(?:pre[ -]?show prayer|hello[, ]+run[ -]?down|intro|lead|outro|end)$/i.test(t) ||
        /^podcast\s*(?:=|T\s*[-–—])/i.test(t)
      ) {
        state = lines.slice(i).some((n) => timestamp(n)) ? "Timestamps" : "More";
      } else if (!isLink && (l.bold || upper(l.text)) && l.text.length < 100) {
        const next = upcoming(i + 1);
        if (boundary || next === "Timestamps") state = next;
        else if (!/\*{2,}|^(?:sir|dame|lady|lord)/i.test(l.text)) state = "More";
      } else if (!isLink && boundary) {
        state = upcoming(i);
      } else if (!isLink && l.text.length > 220 && (l.text.match(/,/g) ?? []).length < 3) {
        state = upcoming(i) === "Timestamps" ? "Timestamps" : "More";
      }
    }
    l.section = state;
    boundary = false;
  }
}

function subheading(text: string): string {
  return '<p class="episode-notes__heading">' + serializeNotes(textNode(text)) + "</p>";
}

type CitationKind = "document" | "archive" | "generic" | "labeled" | "url";

const CITATION_PROMO =
  /(?:^|[/.:])(?:canarycry(?:newstalk|radio)?\.|cagerattlercoffee\.|bestpodcastinthemetaverse\.|patreon\.com|paypal\.com)/i;

function citationNodes(nodes: NoteNode[]): NoteNode[] {
  const t = nodeText(nodes);
  const m = /^[\s→➤►▶•●◦▪‣\-–—↳—]+/u.exec(t);
  return m ? trim(slice(nodes, m[0].length)) : trim(nodes);
}

function citationKind(l: Line): CitationKind | null {
  if (l.kind === "hr" || timestamp(l) || isProducer(l) || l.label || l.ordinal !== undefined)
    return null;
  const links = anchors(l.nodes);
  if (links.length === 0) return null;
  if (links.some((a) => CITATION_PROMO.test(a.attrs["href"] ?? ""))) return null;
  const nodes = citationNodes(l.nodes);
  const t = nodeText(nodes).replace(/\s+/g, " ").trim();
  const m = masked(nodes).replace(/\s+/g, " ").trim();

  const document = links.every((a) => /(?:\.pdf|\.docx?)(?:$|[?#&])/i.test(a.attrs["href"] ?? ""));
  const archive = links.every((a) =>
    /(?:web\.archive\.org|archive\.(?:ph|is|today)|perma\.cc)/i.test(a.attrs["href"] ?? ""),
  );
  const punctuationOnly = /^[\s,;|/&.()[\]<>-]*$/u.test(m.replaceAll(MARK, ""));
  if (links.every((a) => isRawNoteUrl(nodeText(a))) && punctuationOnly) {
    if (document) return "document";
    if (archive) return "archive";
    return "url";
  }

  const unwrapped = t
    .replace(/^[[(]\s*/, "")
    .replace(/\s*[\])]$/, "")
    .trim();
  if (
    /^(?:(?:the|full|original|actual|official|download|read|view)\s+)*(?:pdfs?|documents?|docs?|sources?|archive[ds]?(?:\s+(?:copy|version|link))?|paper|full text|link|here|download|article)$/i.test(
      unwrapped,
    ) &&
    !/^(?:article|paper)$/i.test(unwrapped)
  )
    return "generic";

  // "Full PDF: p. 46", including a second publication link on the same line.
  if (
    /^(?:full\s+)?pdf$/i.test(nodeText(links[0]!).trim()) &&
    /^(?:full\s+)?pdf\s*(?:\||:|,|\s*$)/i.test(t) &&
    t.length <= 180
  ) {
    const outside = m.replaceAll(MARK, "").trim();
    if (
      !outside ||
      /^(?:[|:,]\s*)*(?:(?:particularly|see)\s+)?(?:pp?\.|pages?)[\s\d,–—-]*(?:,?\s*(?:particularly|especially)\s+(?:pp?\.|pages?)[\s\d,–—-]*)?\.?$/i.test(
        outside,
      )
    )
      return "generic";
  }

  if (
    t.length <= 100 &&
    /^(?:archive(?:d)?\s+(?:version|copy)(?:\s+of\b.*)?|original\s+article(?:\s+from\b.*)?|archived\s+clip(?:\s+of\b.*)?)$/i.test(
      unwrapped,
    )
  )
    return "generic";

  if (
    /^(?:(?:sources?|via|see also|citations?|references?|pdfs?|study|report|documents?)\s*:|via\s+\S|\(\s*pdf\s*\)|\[\s*pdf\s*\]|(?:source|document)\s+(?:from|for)\s+|(?:note\s*:\s*)?(?:the\s+)?(?:actual|original)\s+(?:report|document|pdf|paper|study|source)\b)/iu.test(
      t,
    )
  )
    return "labeled";

  return null;
}

const CITATION_STOPWORDS = new Set(
  (
    "the and for with from that this these those about into after before over under are was were has have " +
    "had its their they them his her she him you your our not but how why what when who which will would " +
    "can could says said say new news clip clips note notes source sources via see also pdf full original " +
    "actual official document documents doc docs article report reports study studies paper link links " +
    "archive archived version copy read more http https www com org gov net edition year first second"
  ).split(" "),
);

function citationWords(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w))
      .filter((w) => !CITATION_STOPWORDS.has(w)),
  );
}

function sharedCitationWords(a: string, b: string): number {
  const left = citationWords(a);
  return [...citationWords(b)].filter((w) => left.has(w)).length;
}

function citationEligibleParent(p: Line): boolean {
  if (p.kind === "hr" || /^h[2-6]$/.test(p.kind)) return false;
  if (p.section === "Transcript" || timestamp(p) || isProducer(p)) return false;
  const t = nodeText(citationNodes(p.nodes)).trim();
  if (!t || !/\p{L}{2,}/u.test(t)) return false;
  const h = cleanHeading(t);
  if (LINKS_HEADING.test(h) || TIMESTAMP_HEADING.test(h)) return false;
  if (/^(?:links?|sources?|resources?|more links|more sources)$/i.test(h)) return false;

  const links = anchors(p.nodes);
  if (links.length > 0) {
    // A list of bare URLs contains independent links, not citations of one another.
    if (!p.label && links.every((a) => isRawNoteUrl(nodeText(a))) && onlyLinks(masked(p.nodes)))
      return false;
  } else {
    if (p.section === "Producers") return false;
    if (t.endsWith(":") || upper(t)) return false;
  }
  if (links.some((a) => CITATION_PROMO.test(a.attrs["href"] ?? ""))) return false;
  return true;
}

function citationMatches(p: Line, c: Line, kind: CitationKind): boolean {
  const parentLinks = anchors(p.nodes);
  const parentText = [p.label ?? "", p.text].join(" ");
  const childLinks = anchors(c.nodes);
  if (
    childLinks.every((a) =>
      parentLinks.some((b) => urlKey(a.attrs["href"] ?? "") === urlKey(b.attrs["href"] ?? "")),
    )
  )
    return false;

  if (kind === "generic") return true;
  if (kind === "archive") return true;
  if (kind === "url") {
    // Ordinary URLs are ambiguous after another linked story. Only attach one
    // to an unlinked description that clearly is an item rather than a heading.
    return (
      parentLinks.length === 0 &&
      (p.kind === "li" || /^[\s]*[→•●◦▪‣\-–—]/u.test(p.text)) &&
      p.text.split(/\s+/).length >= 3
    );
  }
  if (kind === "document") {
    if (childLinks.every((a) => isRawNoteUrl(nodeText(a)))) return true;
    return false;
  }

  const t = nodeText(citationNodes(c.nodes));
  const shared = sharedCitationWords(parentText, c.text);
  // "Study:", "Report:" and similar prefixes often introduce an independent
  // headline. Require a stronger connection for those labels.
  const ambiguous = /^(?:study|report|documents?)\s*:/i.test(t);
  if (shared >= (ambiguous ? 2 : 1)) return true;

  // Explicit attribution to a primary document can refer back to the preceding
  // story even when the document has a different title.
  if (
    /^(?:note\s*:\s*)?(?:the\s+)?(?:actual|original)\s+(?:report|document|pdf|paper|study|source)\b/i.test(
      t,
    )
  )
    return true;
  return false;
}

function renderCitations(citations: Line[] | undefined): string {
  if (!citations || citations.length === 0) return "";
  return (
    '<ul class="episode-notes__citations">' +
    citations
      .map((c) => {
        const nodes = citationNodes(c.nodes);
        const t = nodeText(nodes);
        const explicit =
          /^(?:sources?|via|see also|citations?|references?)\b/i.test(t) || /^notes?\s*:/i.test(t);
        return (
          "<li>" +
          (explicit ? "" : '<span class="episode-notes__citation-label">Source:</span> ') +
          serializeNotes(plainNodes(nodes)) +
          "</li>"
        );
      })
      .join("") +
    "</ul>"
  );
}

function appendLinkNote(item: string, extra: string): string {
  const nested = item.indexOf('<ul class="episode-notes__citations">');
  if (nested >= 0) return item.slice(0, nested) + extra + item.slice(nested);
  return item.replace("</li>", extra + "</li>");
}

function renderList(category: Category, lines: Line[]): string {
  let html = "";
  let items = "";
  const listClass =
    category === "Timestamps"
      ? "episode-notes__timeline"
      : category === "Producers"
        ? "episode-notes__credits"
        : "episode-notes__list";
  const flush = () => {
    if (items) html += '<ul class="' + listClass + '">' + items + "</ul>";
    items = "";
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const t = cleanHeading(l.text);
    if (i === 0) {
      const duplicate =
        (category === "Timestamps" && TIMESTAMP_HEADING.test(t)) ||
        (category === "Producers" && /^this episode was produced by$/i.test(t)) ||
        (category === "Transcript" && /^transcripts?$/i.test(t));
      if (duplicate) {
        // Preserve credit wording and dates, but avoid repeating a bare label.
        continue;
      }
    }
    const time = category === "Timestamps" ? timestamp(l) : null;
    if (time) {
      items +=
        '<li class="episode-notes__timestamp"><span class="episode-notes__time">' +
        serializeNotes(textNode(time.time)) +
        '</span><span class="episode-notes__topic">' +
        serializeNotes(
          nodeText(time.topic).trim() || !l.annotation
            ? plainNodes(time.topic)
            : [textNode(l.annotation)],
        ) +
        "</span>" +
        renderCitations(l.citations) +
        "</li>";
      continue;
    }
    const isHead =
      category === "Producers"
        ? isProducer(l) ||
          (CREDIT.test(l.text) && !l.text.includes(":")) ||
          (l.bold && CREDIT.test(cleanHeading(l.text)))
        : heading(l) && anchors(l.nodes).length === 0 && !/[.!?]$/.test(l.text);
    if (isHead) {
      flush();
      html += '<p class="episode-notes__heading">' + serializeNotes(plainNodes(l.nodes)) + "</p>";
      html += renderCitations(l.citations);
      continue;
    }
    if ((category === "More" || category === "Transcript") && l.text.length > 180) {
      flush();
      html += "<p>" + serializeNotes(l.nodes) + "</p>" + renderCitations(l.citations);
      continue;
    }
    const content =
      l.ordinal === undefined
        ? stripBullet(l.nodes)
        : [textNode(String(l.ordinal) + ". "), ...l.nodes];
    const cls = category === "Timestamps" ? ' class="episode-notes__detail"' : "";
    items +=
      "<li" +
      cls +
      ">" +
      serializeNotes(plainNodes(content)) +
      renderCitations(l.citations) +
      "</li>";
  }
  flush();
  return html;
}

export function organizeShowNotes(html: string, episodeTitle = ""): GroupedShowNotes {
  const markerIds = new Map<string, number>();
  const all = flatten(html);
  const taglines: Line[] = [];
  const remaining: Line[] = [];

  for (let i = 0; i < all.length; i++) {
    const l = all[i]!;
    if (l.kind !== "hr" && tagline(l.text)) {
      taglines.push(l);
      continue;
    }
    // Older versions sometimes omit "Recorded Live" but retain the other lines.
    if (
      l.kind !== "hr" &&
      /^canary cry (?:news talk|radio)(?:\s+#?\d+(?:\.\d+)?)?(?:\s*[-–—]?\s*\d{1,2}[./-]\d{1,2}[./-]\d{2,4})?\s*$/i.test(
        l.text,
      ) &&
      all.slice(i + 1, i + 5).some((n) => tagline(n.text))
    ) {
      taglines.push(l);
      continue;
    }
    // A single-line rendering of the same block, separated by slashes.
    const parts = l.text.split(/\s+\/\s+/);
    if (parts.length > 1 && parts.every(tagline)) {
      for (const p of parts) taglines.push({ ...l, nodes: [textNode(p)], text: p });
      continue;
    }
    remaining.push(l);
  }

  classify(remaining);

  // Attach short labels preceding standalone source URLs, common in older notes.
  for (let i = 0; i < remaining.length; i++) {
    const l = remaining[i]!;
    if (l.kind === "hr" || !linkEntry(l)) continue;
    const prev = remaining[i - 1];
    const links = anchors(l.nodes);
    const rawOnly =
      links.length > 0 &&
      links.every((a) => isRawNoteUrl(nodeText(a))) &&
      onlyLinks(masked(l.nodes));
    if (
      rawOnly &&
      prev &&
      !prev.removed &&
      prev.kind !== "hr" &&
      prev.section === l.section &&
      prev.section !== "Producers" &&
      prev.section !== "Transcript" &&
      anchors(prev.nodes).length === 0 &&
      !timestamp(prev) &&
      !LINKS_HEADING.test(cleanHeading(prev.text)) &&
      !TIMESTAMP_HEADING.test(cleanHeading(prev.text)) &&
      !isProducer(prev) &&
      prev.text.length <= 120 &&
      prev.text.split(/\s+/).length <= 16 &&
      !/[.!]$/.test(prev.text) &&
      prev.ordinal === undefined
    ) {
      // An uppercase heading introducing several links is a group heading.
      const next = remaining[i + 1];
      if (upper(prev.text) && next && linkEntry(next) && !/[:?=]$/.test(prev.text)) continue;
      l.label = prev.text
        .replace(BULLET, "")
        .replace(/\s*[:=–—-]\s*$/, "")
        .trim();
      prev.removed = true;
    }
    const next = remaining[i + 1];
    if (
      next &&
      /cagerattlercoffee\.com/i.test(l.text) &&
      /^SD\/TC email Ike for discount$/i.test(next.text)
    ) {
      l.annotation = next.text;
      next.removed = true;
    }
  }

  interface Entry {
    line: Line;
  }
  interface Group {
    title: string;
    head?: Line;
    entries: Entry[];
  }
  const groups: Group[] = [];
  let currentGroup: Group = { title: "", entries: [] };

  const addEntry = (line: Line) => {
    if (!groups.includes(currentGroup)) groups.push(currentGroup);
    currentGroup.entries.push({ line });
  };
  let previousSection: Category = "intro";
  const titleKey = episodeTitle
    .toLowerCase()
    .split("|")[0]!
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

  for (let i = 0; i < remaining.length; i++) {
    const l = remaining[i]!;
    if (l.kind === "hr") continue;
    if (l.removed) continue;
    const t = cleanHeading(l.text);
    if (l.section !== previousSection) {
      currentGroup = { title: "", entries: [] };
      previousSection = l.section;
    }
    if (l.section === "Transcript") continue;

    if (linkEntry(l)) {
      // Don't use producer credit headings as groups for unrelated links.
      addEntry(l);
      l.removed = true;
      continue;
    }

    const time = timestamp(l);
    if (time && l.section === "Timestamps") {
      const topic = nodeText(time.topic).trim();
      const title = topic ? time.time + " · " + topic : time.time;
      currentGroup = { title, head: l, entries: [] };
      continue;
    }
    if (l.text.length > 120 && /[.!?]["”’]?$/.test(l.text)) {
      currentGroup = { title: "", entries: [] };
      continue;
    }
    if (l.section === "intro" && !LINKS_HEADING.test(t)) {
      const key = t
        .toLowerCase()
        .split("|")[0]!
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
      const isTitle =
        (key.length >= 4 &&
          titleKey.length >= 4 &&
          (titleKey.includes(key) || key.includes(titleKey))) ||
        /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(t) ||
        /@/.test(t) ||
        /^(?:canary cry|ccnt|ccr|episode\s+\d)/i.test(t) ||
        /best (?:christian )?podcast in the (?:meta|omni)verse/i.test(t) ||
        /^(?:send|pass it forward|SD\/TC)\b/i.test(t) ||
        taglines.length > 0 ||
        remaining.find((n) => n.kind !== "hr" && (!n.removed || n === l)) === l;
      if (isTitle) {
        currentGroup = { title: "", entries: [] };
        continue;
      }
    }
    if (
      LINKS_HEADING.test(t) ||
      TIMESTAMP_HEADING.test(t) ||
      (heading(l) &&
        anchors(l.nodes).length === 0 &&
        l.section !== "Producers" &&
        !/[.]$/.test(l.text))
    ) {
      currentGroup = {
        title: genericLinks(t) || TIMESTAMP_HEADING.test(t) ? "" : t,
        head: l,
        entries: [],
      };
      if (LINKS_HEADING.test(t) && genericLinks(t)) l.removed = true;
      continue;
    }
  }

  // Remove headings whose entire contents moved into the collected links.
  for (const g of groups) {
    const h = g.head;
    if (!h || h.removed || timestamp(h) || h.section === "Producers") continue;
    const index = remaining.indexOf(h);
    let hasOther = false;
    for (let i = index + 1; i < remaining.length; i++) {
      const n = remaining[i]!;
      if (n.kind === "hr" || n.section !== h.section) break;
      if (groups.some((other) => other !== g && other.head === n)) break;
      if (!n.removed) {
        hasOther = true;
        break;
      }
    }
    if (!hasOther) h.removed = true;
  }

  // Move parent headings such as a weekly aggregation label with their
  // collected child groups, without losing the parent text.
  for (let i = 0; i < remaining.length; i++) {
    const h = remaining[i]!;
    if (h.removed || h.kind === "hr" || h.section !== "intro") continue;
    if (!heading(h) || anchors(h.nodes).length || /[.!?]$/.test(h.text)) continue;
    let j = i + 1;
    while (j < remaining.length && remaining[j]!.kind === "hr") j++;
    const next = remaining[j];
    if (!next || !next.removed || next.section !== "intro") continue;
    const child = groups.find((g) => g.head === next);
    if (!child) continue;
    let allMoved = true;
    for (let k = j; k < remaining.length; k++) {
      const n = remaining[k]!;
      if (n.section !== "intro") break;
      if (!n.removed) {
        allMoved = false;
        break;
      }
    }
    if (allMoved) {
      child.title = cleanHeading(h.text) + (child.title ? " · " + child.title : "");
      h.removed = true;
    }
  }

  // A timestamp without a title still needs to say what happened at that time.
  for (const g of groups) {
    const h = g.head;
    if (!h || h.section !== "Timestamps") continue;
    const time = timestamp(h);
    if (!time || nodeText(time.topic).trim()) continue;
    const first = g.entries[0]?.line;
    if (first) {
      const title =
        first.label ||
        anchors(first.nodes)
          .map((a) => nodeText(a))
          .join(" ");
      h.annotation = title.trim();
      g.title = time.time + " · " + title.trim();
    }
  }

  // Attach only immediately adjacent citations, using the original note order.
  // Each citation is rendered once, beneath its parent, wherever that parent
  // is rendered.
  const collectedLines = new Set(groups.flatMap((g) => g.entries.map((e) => e.line)));
  const attachedCitations = new Set<Line>();
  let citationParent: Line | undefined;
  for (const l of remaining) {
    const visible =
      collectedLines.has(l) || (!l.removed && l.kind !== "hr" && l.section !== "Transcript");
    const kind = visible ? citationKind(l) : null;
    if (kind && citationParent) {
      const p = citationParent;
      const continuation =
        kind === "labeled" &&
        /^sources?\s*:/i.test(nodeText(citationNodes(l.nodes))) &&
        (p.citations ?? []).some(
          (previous) =>
            /^sources?\s*:/i.test(nodeText(citationNodes(previous.nodes))) &&
            sharedCitationWords(previous.text, l.text) > 0,
        );
      if (
        (l.section === p.section || collectedLines.has(l) || collectedLines.has(p)) &&
        l.section !== "Transcript" &&
        (citationMatches(p, l, kind) || continuation)
      ) {
        (p.citations ??= []).push(l);
        attachedCitations.add(l);
        l.removed = true;
        continue;
      }
    }
    // Leave introductory prose unchanged; it is not displayed as a bullet list.
    citationParent =
      visible &&
      !kind &&
      citationEligibleParent(l) &&
      (collectedLines.has(l) || l.section !== "intro")
        ? l
        : undefined;
    if (citationParent && !collectedLines.has(l)) {
      const p = citationParent;
      // A plain-text heading is a section label, not a parent item.
      if (
        anchors(p.nodes).length === 0 &&
        heading(p) &&
        p.section !== "intro" &&
        !/[.!?]$/.test(p.text)
      )
        citationParent = undefined;
    }
  }
  if (attachedCitations.size > 0) {
    for (const g of groups) {
      g.entries = g.entries.filter((e) => !attachedCitations.has(e.line));
    }
  }

  // Deduplicate collected URLs. Preserve distinct descriptive labels when the
  // same destination was named differently.
  const seen = new Map<string, string>();
  const collectedLocations = new Map<string, { items: string[]; index: number }>();

  const takeCitations = (l: Line): Line[] => {
    const result: Line[] = [];
    for (const c of l.citations ?? []) {
      const links = anchors(c.nodes);
      if (links.length > 0 && links.every((a) => seen.has(urlKey(a.attrs["href"] ?? "")))) continue;
      for (const a of links) {
        const key = urlKey(a.attrs["href"] ?? "");
        if (!seen.has(key)) seen.set(key, nodeText(a));
      }
      result.push(c);
    }
    return result;
  };
  let linksHtml = "";
  const renderedGroups: { title: string; items: string[] }[] = [];

  for (const g of groups) {
    let target = g.title ? renderedGroups.find((r) => r.title === g.title) : undefined;
    if (!target) {
      target = { title: g.title, items: [] };
      renderedGroups.push(target);
    }
    const items = target.items;
    for (const { line } of g.entries) {
      const links = anchors(line.nodes);
      const unique = links.filter((a) => {
        const key = urlKey(a.attrs["href"] ?? "");
        if (seen.has(key)) return false;
        seen.set(key, nodeText(a));
        return true;
      });
      // Register duplicates within one line as well.
      const local = new Set<string>();
      const uniqueLinks = unique.filter((a) => {
        const key = urlKey(a.attrs["href"] ?? "");
        if (local.has(key)) return false;
        local.add(key);
        return true;
      });

      let body: string;
      if (uniqueLinks.length === 0) {
        // Nothing needs to be repeated when the same URL appears again.
        // Retain a different descriptive label as extra context on the
        // original entry below.
        const duplicates = links.filter((a) => a.attrs["href"]);
        for (const a of duplicates) {
          const key = urlKey(a.attrs["href"] ?? "");
          const description = line.label || (!isRawNoteUrl(nodeText(a)) ? nodeText(a) : "");
          const original = seen.get(key) ?? "";
          if (description && description.toLowerCase() !== original.toLowerCase()) {
            for (const rg of renderedGroups) {
              const index = rg.items.findIndex((item) => item.includes(markerFor(key)));
              if (index >= 0) {
                const extra = serializeNotes(textNode(description));
                if (!rg.items[index]!.includes(extra)) {
                  rg.items[index] = appendLinkNote(
                    rg.items[index]!,
                    '<span class="episode-notes__link-note">' + extra + "</span>",
                  );
                }
                break;
              }
            }
          }
        }
        if (line.citations?.length) {
          const citations = takeCitations(line);
          if (citations.length > 0) {
            const location = links
              .map((a) => collectedLocations.get(urlKey(a.attrs["href"] ?? "")))
              .find((x) => x !== undefined);
            if (location && location.items[location.index] !== undefined) {
              const old = location.items[location.index]!;
              const nested = renderCitations(citations);
              const end = "</li></ul></li>";
              if (old.includes('<ul class="episode-notes__citations">') && old.endsWith(end)) {
                const inner = nested.slice(nested.indexOf(">") + 1, nested.lastIndexOf("</ul>"));
                location.items[location.index] =
                  old.slice(0, -"</ul></li>".length) + inner + "</ul></li>";
              } else {
                location.items[location.index] =
                  old.slice(0, old.lastIndexOf("</li>")) + nested + "</li>";
              }
            } else {
              for (const c of citations)
                items.push("<li>" + serializeNotes(plainNodes(citationNodes(c.nodes))) + "</li>");
            }
          }
        }
        continue;
      }

      let nodes = stripBullet(line.nodes);
      if (uniqueLinks.length < links.length) {
        const kept = new Set(uniqueLinks.map((a) => urlKey(a.attrs["href"] ?? "")));
        const remove = (ns: NoteNode[]): NoteNode[] =>
          ns.flatMap((n) => {
            if (n.tag === "a") {
              const key = urlKey(n.attrs["href"] ?? "");
              if (!kept.has(key)) return [];
              kept.delete(key);
              return [n];
            }
            return n.tag === "" ? [n] : [{ ...n, children: remove(n.children) }];
          });
        nodes = remove(nodes);
      }
      body = serializeNotes(plainNodes(nodes));
      if (line.label)
        body =
          '<span class="episode-notes__link-label">' +
          serializeNotes(textNode(line.label)) +
          "</span> " +
          body;
      if (line.annotation)
        body +=
          '<span class="episode-notes__link-note">' +
          serializeNotes(textNode(line.annotation)) +
          "</span>";
      const markers = uniqueLinks.map((a) => markerFor(urlKey(a.attrs["href"] ?? ""))).join("");
      const citations = takeCitations(line);
      if (line.citations !== undefined || attachedCitations.size > 0) {
        for (const a of uniqueLinks) {
          collectedLocations.set(urlKey(a.attrs["href"] ?? ""), {
            items,
            index: items.length,
          });
        }
      }
      items.push("<li>" + body + markers + renderCitations(citations) + "</li>");
    }
  }
  // Citations beneath text in other sections are deduplicated as well.
  for (const l of remaining) {
    if (l.citations?.length && !collectedLines.has(l)) {
      l.citations = takeCitations(l);
    }
  }

  // Adjacent untitled groups are one continuous list.
  for (let i = renderedGroups.length - 1; i > 0; i--) {
    const current = renderedGroups[i]!;
    const previous = renderedGroups[i - 1]!;
    if (!current.title && !previous.title) {
      previous.items.push(...current.items);
      renderedGroups.splice(i, 1);
    }
  }
  for (const g of renderedGroups) {
    if (g.items.length === 0) continue;
    if (g.title) linksHtml += subheading(g.title);
    linksHtml +=
      '<ul class="episode-notes__links">' +
      g.items.join("").replace(/<!--link:\d+-->/g, "") +
      "</ul>";
  }

  // Other text under an explicit links/sources heading remains with that
  // section, preserving its original content.
  const buckets = new Map<Category, Line[]>();
  for (const l of remaining) {
    if (l.removed || l.kind === "hr") continue;
    const list = buckets.get(l.section) ?? [];
    list.push(l);
    buckets.set(l.section, list);
  }

  let intro = buckets.get("intro") ?? [];
  const extras: Line[] = [];

  // If the notes have a structured body, collect short introductory
  // announcements separately from the episode description. Keep substantial
  // descriptions visible.
  const structured = [...buckets.keys()].some((k) => k !== "intro") || taglines.length > 0;
  if (structured && intro.length > 0) {
    const visible: Line[] = [];
    for (const l of intro) {
      const announcement =
        /^(?:send address and shirt size|pass it forward calendars|SD\/TC\b)/i.test(l.text);
      if (announcement) extras.push(l);
      else visible.push(l);
    }
    intro = visible;
  }
  if (extras.length > 0) buckets.set("More", [...extras, ...(buckets.get("More") ?? [])]);

  const taglineHtml =
    taglines.length > 0
      ? '<p class="episode-notes__tagline">' +
        taglines.map((l) => serializeNotes(plainNodes(l.nodes))).join("<br />") +
        "</p>"
      : "";
  const introHtml =
    taglineHtml +
    intro
      .map((l) => {
        const content =
          l.ordinal === undefined ? l.nodes : [textNode(String(l.ordinal) + ". "), ...l.nodes];
        return "<p>" + serializeNotes(content) + "</p>" + renderCitations(l.citations);
      })
      .join("");

  const sections: GroupedShowNotes["sections"] = [];
  const order: Category[] = [];
  for (const l of remaining) {
    if (
      (l.section === "Producers" || l.section === "Timestamps" || l.section === "Transcript") &&
      !order.includes(l.section)
    ) {
      order.push(l.section);
    }
  }
  for (const category of order) {
    const list = buckets.get(category) ?? [];
    if (list.length > 0) {
      const rendered = renderList(category, list);
      if (rendered) sections.push({ title: category, html: rendered });
    }
  }
  const linkRest = buckets.get("Links and sources") ?? [];
  const renderedTitles = new Set(
    renderedGroups.filter((g) => g.items.length > 0).map((g) => g.title),
  );
  const remainingLinks = linkRest.filter(
    (l) => !(heading(l) && renderedTitles.has(cleanHeading(l.text))),
  );
  if (remainingLinks.length > 0) linksHtml += renderList("Links and sources", remainingLinks);
  if (linksHtml) sections.push({ title: "Links and sources", html: linksHtml });
  const more = buckets.get("More") ?? [];
  if (more.length > 0) {
    const rendered = renderList("More", more);
    if (rendered) sections.push({ title: "More", html: rendered });
  }
  return { intro: introHtml, sections };

  function markerFor(key: string): string {
    let id = markerIds.get(key);
    if (id === undefined) {
      id = markerIds.size;
      markerIds.set(key, id);
    }
    return "<!--link:" + String(id) + "-->";
  }
}
