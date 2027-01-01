import { describe, expect, it } from "vite-plus/test";
import { organizeShowNotes } from "../../app/lib/organize-show-notes";
import { nodeText, parseNotes, type NoteNode } from "../../app/lib/show-note-links";

function render(items: string[], tag = "li"): string {
  const content = items.map((item) => "<" + tag + ">" + item + "</" + tag + ">").join("");
  const html =
    "<h2>Timestamps</h2><div>0:05 · Opening discussion</div><h2>Links</h2>" +
    (tag === "li" ? "<ul>" + content + "</ul>" : content);
  const notes = organizeShowNotes(html);
  return notes.intro + notes.sections.map((s) => s.html).join("");
}

function nested(html: string): { parent: string; citations: string[] }[] {
  const result: { parent: string; citations: string[] }[] = [];
  const walk = (n: NoteNode) => {
    for (const child of n.children) {
      if (child.tag === "ul" && child.attrs["class"] === "episode-notes__citations") {
        const index = n.children.indexOf(child);
        result.push({
          parent: nodeText(n.children.slice(0, index)).trim(),
          citations: child.children.filter((c) => c.tag === "li").map((c) => nodeText(c).trim()),
        });
      }
      walk(child);
    }
  };
  walk(parseNotes(html));
  return result;
}

const article =
  '<a href="https://example.com/climate">New climate study shocks scientists</a> (Example)';

describe("show note citations", () => {
  it.each([
    ["https://example.org/climate.pdf"],
    ["https://web.archive.org/web/2020/https://example.com/climate"],
    ['<a href="https://example.org/climate.pdf">Full PDF</a>'],
    ['<a href="https://example.org/document">-Document</a>'],
    ['<a href="https://example.org/archive">Archive</a>'],
    ['<a href="https://example.org/climate.pdf">Full PDF</a>: pp. 27–36.'],
    [
      '<a href="https://example.org/climate.pdf">Full PDF</a> | <a href="https://example.org/publication">Publication</a>: particularly p. 30.',
    ],
    ['→ Source: <a href="https://example.org/report">Climate report details</a>'],
    ['See also: <a href="https://example.org/climate">Climate data</a>'],
    ['Via <a href="https://example.org/climate">Climate data</a>'],
  ])("nests a citation beneath the preceding item: %s", (citation) => {
    const html = render([article, citation]);
    expect(nested(html)).toHaveLength(1);
    expect(nested(html)[0]!.parent).toContain("New climate study shocks scientists");
  });

  it("recognizes citations in div-based feed content", () => {
    const html = render([article, "https://example.org/climate.pdf"], "div");
    expect(nested(html)[0]?.citations[0]).toContain("example.org/climate.pdf");
  });

  it("nests a PDF beneath a plain-text description", () => {
    const html = render([
      "We discussed the climate findings during this part of the show.",
      '<a href="https://example.org/climate.pdf">PDF</a>',
    ]);
    expect(nested(html)).toHaveLength(1);
    expect(nested(html)[0]!.parent).toContain("We discussed the climate findings");
    expect(html.match(/href="https:\/\/example.org\/climate.pdf"/g)).toHaveLength(1);
  });

  it("keeps consecutive citations under the same parent", () => {
    const html = render([
      article,
      '<a href="https://example.org/one.pdf">PDF</a>',
      '<a href="https://example.org/two">Archive</a>',
      '<a href="https://example.com/next">Another independent news headline</a>',
    ]);
    expect(nested(html)).toHaveLength(1);
    expect(nested(html)[0]!.citations).toHaveLength(2);
    expect(html).toMatch(/<li><a[^>]*>Another independent news headline<\/a><\/li>/);
  });

  it.each(
    [
      [
        [
          article,
          '<a href="https://example.org/other">Scientists announce a different discovery</a>',
        ],
      ],
      [
        [
          article,
          '<a href="https://example.org/other.pdf">Government releases annual budget</a> (Government)',
        ],
      ],
      [
        [
          article,
          'Report: <a href="https://example.org/other">Elections scheduled for next year</a>',
        ],
      ],
      [["<strong>SOURCES</strong>", '<a href="https://example.org/one.pdf">PDF</a>']],
      [['<a href="https://example.org/one.pdf">PDF</a>']],
      [["https://example.org/one", "https://example.org/two.pdf"]],
      [[article, "https://example.org/unrelated"]],
      [[article, "https://cagerattlercoffee.com/"]],
    ],
  )("leaves independent items separate: %j", (items) => {
    expect(nested(render(items))).toHaveLength(0);
  });

  it("does not attach a citation across a horizontal rule or a new heading", () => {
    for (const boundary of ["</ul><hr /><ul>", "</ul><h3>OTHER TOPIC</h3><ul>"]) {
      const html =
        "<h2>Links</h2><ul><li>" +
        article +
        "</li>" +
        boundary +
        '<li><a href="https://example.org/one.pdf">PDF</a></li></ul>';
      const notes = organizeShowNotes(html);
      expect(nested(notes.intro + notes.sections.map((s) => s.html).join(""))).toHaveLength(0);
    }
  });

  it("deduplicates citation links and preserves existing title-and-URL entries", () => {
    const html = render(
      [
        article,
        '<a href="https://example.org/climate.pdf">Full PDF</a>',
        "https://example.org/climate.pdf",
        "An older headline",
        "https://example.org/older",
      ],
      "div",
    );
    expect(html.match(/href="https:\/\/example.org\/climate.pdf"/g)).toHaveLength(1);
    expect(nested(html)).toHaveLength(1);
    expect(html).toContain('<span class="episode-notes__link-label">An older headline</span>');
  });

  it("does not repeat a citation already included in its parent", () => {
    const parent = '<a href="https://example.org/climate.pdf">New climate study</a>';
    const html = render([parent, "https://example.org/climate.pdf"]);
    expect(html.match(/href="https:\/\/example.org\/climate.pdf"/g)).toHaveLength(1);
    expect(nested(html)).toHaveLength(0);
  });
});
