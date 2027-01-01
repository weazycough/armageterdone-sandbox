import { describe, expect, it } from "vite-plus/test";
import { groupShowNotes } from "../../app/lib/show-note-sections";

describe("groupShowNotes", () => {
  it("keeps the introduction visible and groups producer credits and timestamps", () => {
    const html = [
      "<div>Episode introduction</div>",
      "<div><strong>This Episode was Produced By:</strong></div>",
      "<div><strong>Executive Producers</strong></div>",
      "<div>Jane D</div>",
      "<div><strong>Producers of TIME</strong></div>",
      "<div>Timestampers: John D</div>",
      "<div>TOPIC 12:30</div>",
      "<div>A story link</div>",
    ].join("");
    const grouped = groupShowNotes(html);
    expect(grouped.intro).toContain("Episode introduction");
    expect(grouped.sections.map((section) => section.title)).toEqual(["Producers", "Timestamps"]);
    expect(grouped.sections[0]?.html).toContain("Jane D");
    expect(grouped.sections[0]?.html).toContain("Timestampers: John D");
    expect(grouped.sections[1]?.html).toContain("TOPIC 12:30");
  });

  it("groups resource headings and keeps their links", () => {
    const html =
      '<div>Summary paragraph</div><div><h2>Primary academic resources</h2></div><div><a href="https://example.com/source">Source</a></div>';
    const grouped = groupShowNotes(html);
    expect(grouped.intro).toContain("Summary paragraph");
    expect(grouped.sections).toHaveLength(1);
    expect(grouped.sections[0]?.title).toBe("Links and sources");
    expect(grouped.sections[0]?.html).toContain('href="https://example.com/source"');
  });

  it("leaves notes without recognizable section headings open", () => {
    const html = "<p>A short episode description.</p>";
    expect(groupShowNotes(html)).toEqual({ intro: html, sections: [] });
  });
});
