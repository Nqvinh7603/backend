import { describe, expect, it } from "vitest";
import { buildVocab, extractVocab, letterOf, meaningLine, plainTerm, searchKey, termSlug, unquote } from "./parse";

const viPost = [
  "## Câu hỏi phỏng vấn",
  "| Không | phải | từ vựng | đâu |",
  "",
  "## Từ vựng tiếng Anh",
  "",
  "| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |",
  "| --- | --- | --- | --- |",
  '| cache-aside | /kæʃ əˈsaɪd/ | app tự đọc cache | "We use cache-aside." |',
  '| **hit rate** | /hɪt reɪt/ | tỉ lệ đọc trúng cache | "Hit rate went up." |',
  "| broken row |",
  "| no meaning | /x/ |  | \"Oops.\" |",
  '| `a \\| b` | | toán tử hoặc | "Use `a | b` here." |',
  "",
  "Tiếp theo: [bài sau](/posts/x).",
  "",
  "---",
  "",
  "| after | the | rule | x |",
].join("\n");

const enPost = [
  "## Useful phrases for interviews",
  "",
  '- "We use **cache-aside** with write-around."',
  '- "I\'d delete rather than update the cache,',
  '  because writers can race."',
  "- ",
  "",
  "## Next section",
  '- "not a phrase"',
].join("\n");

describe("extractVocab", () => {
  it("Given a Vietnamese vocabulary table, When extracted, Then each valid row becomes a term and other sections are ignored", () => {
    const { terms, phrases } = extractVocab(viPost);
    expect(terms.map((term) => term.term)).toEqual(["cache-aside", "hit rate", "a | b"]);
    expect(terms[0]).toEqual({ term: "cache-aside", ipa: "/kæʃ əˈsaɪd/", meaning: "app tự đọc cache", example: "We use cache-aside." });
    expect(terms[2].ipa).toBeUndefined();
    expect(terms[2].example).toBe("Use `a | b` here.");
    expect(phrases).toEqual([]);
  });

  it("Given broken rows, When extracted, Then they are reported as issues instead of throwing", () => {
    const { issues } = extractVocab(viPost);
    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatch(/1 cells/);
    expect(issues[1]).toMatch(/without term or meaning/);
  });

  it("Given an English phrase list with a wrapped item, When extracted, Then items are unquoted and joined, the empty one reported", () => {
    const { phrases, terms, issues } = extractVocab(enPost);
    expect(terms).toEqual([]);
    expect(phrases).toEqual(["We use **cache-aside** with write-around.", "I'd delete rather than update the cache, because writers can race."]);
    expect(issues).toEqual(["empty list item"]);
  });

  it("Given a section wrapped in ::::deep, When extracted, Then the table inside is still read", () => {
    const wrapped = ["## Từ vựng tiếng Anh", "", "::::deep[Bảng]", "| Term | Phát âm | Nghĩa | Ví dụ |", "| --- | --- | --- | --- |", '| ledger | /ˈledʒ.ɚ/ | sổ cái | "Every change is a ledger entry." |', "::::"].join("\n");
    expect(extractVocab(wrapped).terms.map((term) => term.term)).toEqual(["ledger"]);
  });

  it("Given a heading inside a code fence, When extracted, Then it does not start a vocabulary section", () => {
    expect(extractVocab(["```md", "## Từ vựng tiếng Anh", "| a | b | c | d |", "| --- | --- | --- | --- |", "| x | y | z | w |", "```"].join("\n")).terms).toEqual([]);
  });

  it("Given a post without a vocabulary section, When extracted, Then nothing is returned", () => {
    expect(extractVocab("# Title\n\nBody")).toEqual({ terms: [], phrases: [], issues: [] });
  });
});

describe("buildVocab", () => {
  const other = ["## Từ vựng tiếng Anh", "| Term | Phát âm | Nghĩa | Ví dụ |", "| --- | --- | --- | --- |", '| Cache aside | | đọc cache trước | "Cache-aside again." |', '| hit rate | /hɪt/ | tỉ lệ đọc trúng cache | "Hit rate went up." |'].join("\n");

  it("Given the same term in two posts, When built, Then entries merge meanings, examples, posts and stages without duplicates", () => {
    const { terms } = buildVocab(
      [
        { slug: "p1", body: viPost },
        { slug: "p2", body: other },
      ],
      (slug) => (slug === "p1" ? "database" : undefined),
    );
    const cache = terms.find((term) => term.id === "cache-aside")!;
    expect(cache.term).toBe("cache-aside");
    expect(cache.meanings).toEqual(["app tự đọc cache", "đọc cache trước"]);
    expect(cache.examples).toEqual(["We use cache-aside.", "Cache-aside again."]);
    expect(cache.posts).toEqual(["p1", "p2"]);
    expect(cache.stages).toEqual(["database"]);
    const hit = terms.find((term) => term.id === "hit-rate")!;
    expect(hit.meanings).toEqual(["tỉ lệ đọc trúng cache"]);
    expect(hit.examples).toEqual(["Hit rate went up."]);
    expect(terms.map((term) => term.term)).toEqual(["a | b", "cache-aside", "hit rate"]);
  });

  it("Given identical phrases in two posts, When built, Then they merge into one phrase with both sources and a stable id", () => {
    const { phrases } = buildVocab(
      [
        { slug: "p1", body: enPost },
        { slug: "p2", body: '## Useful phrases for interviews\n\n- "We use cache-aside with write-around."' },
      ],
      () => "spring",
    );
    expect(phrases).toHaveLength(2);
    expect(phrases[0].posts).toEqual(["p1", "p2"]);
    expect(new Set(phrases.map((phrase) => phrase.id)).size).toBe(2);
  });

  it("Given irregular rows, When built, Then issues carry the post slug", () => {
    expect(buildVocab([{ slug: "p1", body: viPost }], () => undefined).issues[0]).toMatch(/^p1: /);
  });
});

describe("helpers", () => {
  it("normalizes terms, letters and search keys", () => {
    expect(termSlug("Fan-out")).toBe(termSlug("fan out"));
    expect(termSlug("I/O-bound")).toBe("i-o-bound");
    expect(plainTerm("**`@Transactional`**")).toBe("@Transactional");
    expect(unquote('“Quoted.”')).toBe("Quoted.");
    expect(letterOf("@Transactional")).toBe("#");
    expect(letterOf("idempotent")).toBe("I");
    expect(searchKey("Đọc **trúng** cache")).toBe("doc trung cache");
    expect(meaningLine({ meanings: ["a", "b", "c", "d"] })).toBe("a; b; c");
  });
});
