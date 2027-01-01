import { describe, expect, it } from "vite-plus/test";
import { organizeShowNotes } from "../../app/lib/organize-show-notes";
import { findNoteLinks, linkifyShowNotes } from "../../app/lib/show-note-links";

describe("show notes linkify", () => {
  it("hides protocols, leading www, and trailing slashes without changing the destination", () => {
    expect(linkifyShowNotes("<p>Visit https://www.cagerattlercoffee.com/shop/ today.</p>")).toBe(
      '<p>Visit <a href="https://www.cagerattlercoffee.com/shop/" target="_blank" rel="noopener noreferrer">cagerattlercoffee.com/shop</a> today.</p>',
    );
    expect(linkifyShowNotes("http://canarycry.com/")).toContain(">canarycry.com</a>");
    expect(linkifyShowNotes("http://canarycry.com/")).toContain('href="http://canarycry.com/"');
  });

  it("links bare domains and domains with paths", () => {
    const text =
      "cagerattlercoffee.com canarycry.com patreon.com/canary www.x.com bit.ly/abc CanaryCry.Support";
    expect(findNoteLinks(text).map((m) => m.href)).toEqual([
      "https://cagerattlercoffee.com",
      "https://canarycry.com",
      "https://patreon.com/canary",
      "https://www.x.com",
      "https://bit.ly/abc",
      "https://CanaryCry.Support",
    ]);
  });

  it("leaves surrounding punctuation outside links and keeps balanced parentheses", () => {
    const found = findNoteLinks(
      '(See canarycry.com), read https://example.com/a?b=1&c=2. "patreon.com/ccnt"! https://en.wikipedia.org/wiki/Foo_(bar).',
    );
    expect(found.map((m) => m.raw)).toEqual([
      "canarycry.com",
      "https://example.com/a?b=1&c=2",
      "patreon.com/ccnt",
      "https://en.wikipedia.org/wiki/Foo_(bar)",
    ]);
    expect(linkifyShowNotes("<p>(canarycry.com).</p>")).toContain("</a>).</p>");
  });

  it("does not link abbreviations, numbers, unknown domains, or email addresses", () => {
    const text = [
      "e.g. U.S. version 1.5 on 12.14.2026, file.unknown, person",
      "example.com, and it.In another",
    ].join("@");
    expect(findNoteLinks(text)).toEqual([]);
    expect(linkifyShowNotes("<p>" + text + "</p>")).toBe("<p>" + text + "</p>");
  });

  it("cleans existing raw URL anchors while preserving descriptive anchor text", () => {
    const html = linkifyShowNotes(
      '<p><a href="https://www.canarycry.com/"><strong>https://www.canarycry.com/</strong></a> and <a href="https://example.com/">our source</a></p>',
    );
    expect(html).toBe(
      '<p><a href="https://www.canarycry.com/" target="_blank" rel="noopener noreferrer">canarycry.com</a> and <a href="https://example.com/" target="_blank" rel="noopener noreferrer">our source</a></p>',
    );
  });

  it("does not create links from unsafe existing anchors", () => {
    expect(linkifyShowNotes('<a href="javascript:alert(1)">bad</a>')).not.toContain("javascript:");
  });
});

describe("organizeShowNotes", () => {
  it("puts the recurring tagline in its own paragraph at the top", () => {
    const html = [
      "<p>Episode title</p>",
      "<div><strong>Canary Cry News Talk - 12.14.2026 - Recorded Live to 1s and 0s</strong></div>",
      "<div><strong>Deconstructing World Events from a Biblical Worldview</strong></div>",
      "<div><strong>Declaring Jesus as Lord amidst the Fifth Generation War!</strong></div>",
      "<p>Episode description.</p>",
    ].join("");
    const notes = organizeShowNotes(html);
    expect(notes.intro).toBe(
      '<p class="episode-notes__tagline">Canary Cry News Talk - 12.14.2026 - Recorded Live to 1s and 0s<br />Deconstructing World Events from a Biblical Worldview<br />Declaring Jesus as Lord amidst the Fifth Generation War!</p><p>Episode title</p><p>Episode description.</p>',
    );
    expect(notes.sections).toEqual([]);
  });

  it.each([
    [
      "Canary Cry News Talk #638 - 06.27.2023 - Recorded Live to Tape",
      "Deconstructing Corporate Mainstream Media News from a Biblical Worldview",
    ],
    [
      "Canary Cry News Talk - Recorded Live to 1s and 0s",
      "A Podcast that Deconstructs Mainstream Media News from a Biblical Worldview.",
    ],
    [
      "Canary Cry Radio #210 – 12.01.2026 – Recorded Live to 1s and 0s",
      "Declaring Jesus as Lord amidst the Fifth Generation War!",
    ],
  ])("extracts tagline variants: %s", (first, second) => {
    const notes = organizeShowNotes("<p>" + first + "<br />" + second + "</p><p>Description.</p>");
    expect(
      notes.intro.startsWith(
        '<p class="episode-notes__tagline">' + first + "<br />" + second + "</p>",
      ),
    ).toBe(true);
  });

  it("leaves ordinary descriptions and sentences in place", () => {
    const notes = organizeShowNotes(
      "<p>A short episode description.</p><p>On this show we discuss our biblical worldview.</p>",
    );
    expect(notes).toEqual({
      intro:
        "<p>A short episode description.</p><p>On this show we discuss our biblical worldview.</p>",
      sections: [],
    });
  });

  it("collects and deduplicates standalone links while retaining inline links", () => {
    const html = [
      "<p>We discussed the story on canarycry.com with our guest.</p>",
      "<div>LINKTREE: CanaryCry.Party</div>",
      "<div><strong>This Episode was Produced By:</strong></div>",
      "<div>Jane D</div>",
      "<div><strong>Timestamps</strong></div>",
      "<div><strong>INTRO 0:05</strong></div>",
      '<div><a href="https://example.com/article">An article</a> (Example)</div>',
      "<div>A second topic</div>",
      "<div><strong>Additional stories</strong></div>",
      '<div><a href="https://example.com/article">An article</a></div>',
      "<div>https://example.org/other</div>",
    ].join("");
    const notes = organizeShowNotes(html);
    expect(notes.intro).toContain("We discussed the story on ");
    expect(notes.intro).toContain('href="https://canarycry.com"');
    expect(notes.intro).not.toContain("CanaryCry.Party");
    const links = notes.sections.find((s) => s.title === "Links and sources")!.html;
    expect(links).toContain("LINKTREE:");
    expect(links).toContain("0:05 · INTRO");
    expect(links).toContain("Additional stories");
    expect(links.match(/href="https:\/\/example.com\/article"/g)).toHaveLength(1);
    expect(links).toContain("https://example.org/other");
    const times = notes.sections.find((s) => s.title === "Timestamps")!.html;
    expect(times).toContain(
      '<span class="episode-notes__time">0:05</span><span class="episode-notes__topic">INTRO</span>',
    );
    expect(notes.sections.find((s) => s.title === "Producers")!.html).toContain("Jane D");
  });
});
