import { describe, expect, it } from "vitest";
import { yearStrings } from "./strings";
import { commitDate, commitsOf, formatCount, formatYear, FULL_MASK, ITEMS, maskOf, parseYear, titleOf, TOTAL, yearImagePath, yearResultPath, type YearTitle } from "./year";

const MASKS = Array.from({ length: FULL_MASK + 1 }, (_, mask) => mask);
const LOCALES = ["vi", "en"] as const;
const only = (...ids: string[]) => maskOf(ITEMS.map((item) => ids.includes(item.id)));

describe("result in the URL", () => {
  it("Given every combination of answers, When written and read back, Then it is the same result with one spelling", () => {
    expect(MASKS.every((mask) => parseYear(formatYear(mask)) === mask)).toBe(true);
    expect(new Set(MASKS.map(formatYear)).size).toBe(1 << TOTAL);
  });

  it.each(["", "1-", "1-ab", "1-abcd", "1-ABC", "2-abc", "abc", "1-xyz", " 1-abc", "1-abc\n", "1-abc/", "01-abc", "1--ab", "1-%20a", "1-0x1"])("Given a broken value %j, Then there is no result", (value) => {
    expect(parseYear(value)).toBeNull();
  });

  it("Given answers in the order asked, Then the first answer is the lowest bit", () => {
    expect(maskOf([true])).toBe(1);
    expect(maskOf(ITEMS.map(() => true))).toBe(FULL_MASK);
    expect(yearResultPath("vi", 1)).toBe("/share/nam-2026/1-001/");
    expect(yearResultPath("en", FULL_MASK)).toBe("/en/share/nam-2026/1-fff/");
    expect(yearImagePath("vi", "post", null)).toBe("/card/nam-2026/vi/post/cover");
  });
});

describe("title rule", () => {
  it("Given every combination, Then it has exactly one title and every title can be reached", () => {
    const found = new Map<YearTitle, number>();
    for (const mask of MASKS) {
      const title = titleOf(mask);
      expect(titleOf(mask)).toBe(title);
      found.set(title, (found.get(title) ?? 0) + 1);
    }
    expect([...found.keys()].sort()).toEqual(Object.keys(yearStrings("vi").titles).sort());
    // Chỉ người toàn "Không" và toàn "Có" mới nhận hai danh hiệu riêng.
    expect(found.get("none")).toBe(1);
    expect(found.get("all")).toBe(1);
  });

  it("Given typical answers, Then the title follows the group that stands out", () => {
    expect(titleOf(0)).toBe("none");
    expect(titleOf(FULL_MASK)).toBe("all");
    expect(titleOf(only("where"))).toBe("calm");
    expect(titleOf(only("midnight", "restart", "where"))).toBe("fire");
    expect(titleOf(only("friday", "lgtm", "ai"))).toBe("luck");
    expect(titleOf(only("works", "todo", "meeting"))).toBe("later");
    expect(titleOf(only("linkedin", "interview", "todo"))).toBe("door");
    expect(titleOf(only("delete", "friday", "todo"))).toBe("clean");
  });
});

describe("the log", () => {
  it("Given every yes, Then commits run from January to December with real 2026 weekdays and distinct hashes", () => {
    const commits = commitsOf(FULL_MASK);
    const days = commits.map(({ at: [month, day] }) => month * 100 + day);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    for (const { at: [month, day, weekday] } of commits) expect(new Date(Date.UTC(2026, month - 1, day)).getUTCDay()).toBe(weekday);
    expect(new Set(commits.map((commit) => commit.hash)).size).toBe(TOTAL);
    expect(commits.every((commit) => /^[0-9a-f]{7}$/.test(commit.hash))).toBe(true);
  });

  it("Given a locale, Then dates and numbers are written its way", () => {
    expect(commitDate("vi", ITEMS[0])).toBe("T6 13/03 16:55");
    expect(commitDate("en", ITEMS[0])).toBe("Fri Mar 13 16:55");
    expect(formatCount("vi", 48213)).toBe("48.213");
    expect(formatCount("en", 4812)).toBe("4,812");
    expect(formatCount("vi", 0)).toBe("0");
  });
});

describe("copy", () => {
  it.each(LOCALES)("Given %s, Then every question and title has text, without exclamation marks or emoji", (locale) => {
    const t = yearStrings(locale);
    const texts = [t.open, t.start, t.ask, t.yes, t.no, t.jd, t.sharedLead, t.sharedStart, ...ITEMS.flatMap((item) => Object.values(t.items[item.id])), ...Object.values(t.titles).flatMap((title) => Object.values(title))];
    for (const text of texts) {
      expect(text.trim().length, text).toBeGreaterThan(0);
      expect(text, text).not.toMatch(/!|\p{Extended_Pictographic}/u);
    }
  });

  it("Given both languages, Then they have the same keys and no text is left untranslated", () => {
    const [vi, en] = LOCALES.map(yearStrings);
    expect(Object.keys(en)).toEqual(Object.keys(vi));
    for (const item of ITEMS) for (const key of ["question", "detail", "commit"] as const) expect(en.items[item.id][key]).not.toBe(vi.items[item.id][key]);
  });

  it("Given a commit message, Then it fits one line of the sheet at 390px", () => {
    for (const item of ITEMS) {
      expect(yearStrings("vi").items[item.id].commit.length, item.id).toBeLessThanOrEqual(33);
      expect(yearStrings("en").items[item.id].commit.length, item.id).toBeLessThanOrEqual(32);
    }
  });
});
