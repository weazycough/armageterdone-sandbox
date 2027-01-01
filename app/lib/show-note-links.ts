// Link detection shared by every episode's show notes. Input is sanitized HTML.
import { SHOW_NOTE_TLDS } from "./show-note-tlds.ts";

export interface NoteNode {
  tag: string;
  text: string;
  attrs: Record<string, string>;
  children: NoteNode[];
}

const TLDS = new Set(SHOW_NOTE_TLDS.split(" "));

export function element(
  tag: string,
  attrs: Record<string, string> = {},
  children: NoteNode[] = [],
): NoteNode {
  return { tag, text: "", attrs, children };
}

export function textNode(text: string): NoteNode {
  return { tag: "", text, attrs: {}, children: [] };
}

export function nodeText(nodes: NoteNode[] | NoteNode): string {
  if (!Array.isArray(nodes)) return nodes.tag === "" ? nodes.text : nodeText(nodes.children);
  return nodes.map((n) => nodeText(n)).join("");
}

export function decodeNote(s: string): string {
  return s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (all, code: string) => {
    const c = code.toLowerCase();
    if (c.startsWith("#")) {
      const n = c.startsWith("#x")
        ? Number.parseInt(c.slice(2), 16)
        : Number.parseInt(c.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    }
    return (
      ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " } as Record<string, string>)[
        c
      ] ?? all
    );
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function serializeNotes(nodes: NoteNode[] | NoteNode): string {
  if (Array.isArray(nodes)) return nodes.map((n) => serializeNotes(n)).join("");
  if (nodes.tag === "") return escapeHtml(nodes.text).replace(/&quot;/g, '"');
  const attrs = Object.entries(nodes.attrs)
    .map(([k, v]) => " " + k + '="' + escapeHtml(v) + '"')
    .join("");
  if (nodes.tag === "br" || nodes.tag === "hr") return "<" + nodes.tag + attrs + " />";
  return "<" + nodes.tag + attrs + ">" + serializeNotes(nodes.children) + "</" + nodes.tag + ">";
}

export function parseNotes(html: string): NoteNode {
  const root = element("root");
  const stack = [root];
  for (const token of html.match(/<!--[\s\S]*?-->|<\/?[a-z][^>]*>|[^<]+|</gi) ?? []) {
    const parent = stack.at(-1)!;
    if (token.startsWith("<!--")) continue;
    const m = /^<(\/)?([a-z][\w-]*)\b([\s\S]*?)\/?>$/i.exec(token);
    if (m === null) {
      parent.children.push(textNode(decodeNote(token)));
      continue;
    }
    const tag = m[2]!.toLowerCase();
    if (m[1]) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i]!.tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of m[3]!.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs[a[1]!.toLowerCase()] = decodeNote(a[2] ?? a[3] ?? a[4] ?? "");
    }
    const node = element(tag, attrs);
    parent.children.push(node);
    if (tag !== "br" && tag !== "hr") stack.push(node);
  }
  return root;
}

const DOMAIN =
  "(?:[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?\\.)+(?:xn--[a-z0-9-]+|\\p{L}{2,63})(?![\\p{L}\\p{N}_-])";
const URL_CHAR = '[^\\s<>"“”‘’\\u0000-\\u001f]';
const URL_PATTERN = new RegExp(
  "(?:https?:\\/\\/|htts:\\/\\/)" +
    URL_CHAR +
    "+|" +
    DOMAIN +
    "(?::\\d{1,5}(?=[/?#\\s.,;!)]|$))?(?:[/?#]" +
    URL_CHAR +
    "*)?",
  "giu",
);

function trimPunctuation(value: string): string {
  let s = value;
  while (s.length > 0) {
    const last = s.at(-1)!;
    if (last === ")" || last === "]" || last === "}") {
      const open = last === ")" ? "(" : last === "]" ? "[" : "{";
      if (s.split(last).length <= s.split(open).length) break;
      s = s.slice(0, -1);
    } else if (".,;:!?'}*\"".includes(last)) {
      s = s.slice(0, -1);
    } else break;
  }
  return s;
}

export interface NoteLinkMatch {
  start: number;
  end: number;
  raw: string;
  href: string;
}

export function findNoteLinks(text: string): NoteLinkMatch[] {
  const matches: NoteLinkMatch[] = [];
  for (const m of text.matchAll(URL_PATTERN)) {
    const start = m.index;
    const before = start > 0 ? text[start - 1]! : "";
    if (before && /[\p{L}\p{N}_@./:\\-]/u.test(before)) continue;
    const raw = trimPunctuation(m[0].split("...")[0] ?? "");
    if (!raw) continue;
    const explicit = /^(?:https?:\/\/|htts:\/\/)/i.test(raw);
    const href = explicit ? raw.replace(/^htts:\/\//i, "https://") : "https://" + raw;
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      continue;
    }
    if (!url.hostname) continue;
    if (!explicit) {
      const labels = url.hostname.toLowerCase().split(".");
      const tld = labels.at(-1) ?? "";
      if (labels.length < 2 || !TLDS.has(tld)) continue;
      // Avoid joining sentences written without a space, such as "it.In".
      const originalTld =
        raw
          .split(/[/?#:]/)[0]!
          .split(".")
          .at(-1) ?? "";
      if (originalTld.length <= 2 && /^[A-Z][a-z]$/.test(originalTld) && !/[/?#]/.test(raw))
        continue;
    } else if (!/^https?:\/\/[^/?#\s]+/i.test(href)) {
      continue;
    }
    matches.push({ start, end: start + raw.length, raw, href });
  }
  return matches;
}

/** Remove the protocol, a leading www., and trailing slashes from displayed URLs. */
export function displayNoteUrl(value: string): string {
  return value
    .trim()
    .replace(/^(?:https?:\/\/|htts:\/\/)/i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "");
}

export function isRawNoteUrl(value: string): boolean {
  const s = value.trim();
  const found = findNoteLinks(s);
  return found.length === 1 && found[0]!.start === 0 && found[0]!.end === s.length;
}

function safeHref(href: string): boolean {
  return /^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i.test(href.trim());
}

function anchor(href: string, children: NoteNode[], old: Record<string, string> = {}): NoteNode {
  if (!safeHref(href)) return element("span", {}, children);
  const attrs: Record<string, string> = { href };
  if (/^https?:\/\//i.test(href)) {
    const rel = ["noopener", "noreferrer"];
    if ((old["rel"] ?? "").split(/\s+/).includes("nofollow")) rel.push("nofollow");
    attrs["target"] = "_blank";
    attrs["rel"] = rel.join(" ");
  }
  return element("a", attrs, children);
}

// The URL display is cleaned even when the surrounding anchor uses descriptive
// text. Keep the original anchors' destinations unchanged.
function shortenDescriptive(nodes: NoteNode[]): void {
  for (const n of nodes) {
    if (n.tag === "") {
      let result = "";
      let cursor = 0;
      for (const m of findNoteLinks(n.text)) {
        result += n.text.slice(cursor, m.start) + displayNoteUrl(m.raw);
        cursor = m.end;
      }
      n.text = result + n.text.slice(cursor);
    } else shortenDescriptive(n.children);
  }
}

function trimAnchor(nodes: NoteNode[]): NoteNode[] {
  const chars = nodeText(nodes);
  const leading = chars.length - chars.trimStart().length;
  const end = chars.trimEnd().length;
  let pos = 0;
  const walk = (items: NoteNode[]): NoteNode[] =>
    items.flatMap((n) => {
      if (n.tag === "") {
        const from = Math.max(pos, leading);
        const to = Math.min(pos + n.text.length, end);
        const offset = pos;
        pos += n.text.length;
        return from < to ? [textNode(n.text.slice(from - offset, to - offset))] : [];
      }
      const children = walk(n.children);
      return children.length ? [{ ...n, children }] : [];
    });
  return walk(nodes);
}

export function linkifyNodes(nodes: NoteNode[]): NoteNode[] {
  const out: NoteNode[] = [];
  for (const n of nodes) {
    if (n.tag === "") {
      let cursor = 0;
      for (const m of findNoteLinks(n.text)) {
        if (m.start > cursor) out.push(textNode(n.text.slice(cursor, m.start)));
        out.push(anchor(m.href, [textNode(displayNoteUrl(m.raw))]));
        cursor = m.end;
      }
      if (cursor < n.text.length) out.push(textNode(n.text.slice(cursor)));
    } else if (n.tag === "a") {
      const original = nodeText(n);
      if (original.trim() === "") {
        if (original) out.push(textNode(original));
        continue;
      }
      const href = n.attrs["href"];
      if (!href) {
        out.push(...linkifyNodes(n.children));
        continue;
      }
      const normalized = original.replace(/\s+/g, " ").trim();
      if (isRawNoteUrl(normalized)) {
        if (/^\s/.test(original)) out.push(textNode(" "));
        out.push(anchor(href, [textNode(displayNoteUrl(normalized))], n.attrs));
        if (/\s$/.test(original)) out.push(textNode(" "));
        continue;
      }
      shortenDescriptive(n.children);
      const lead = /^\s/.test(original);
      const tail = /\s$/.test(original);
      if (lead) out.push(textNode(" "));
      out.push(anchor(href, trimAnchor(n.children), n.attrs));
      if (tail) out.push(textNode(" "));
    } else {
      out.push({ ...n, children: linkifyNodes(n.children) });
    }
  }
  return out;
}

export function linkifyShowNotes(html: string): string {
  return serializeNotes(linkifyNodes(parseNotes(html).children));
}
