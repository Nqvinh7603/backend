import { describe, expect, it } from "vitest";
import { locales } from "@/lib/i18n";
import { BANK, LATE_LOSS } from "./bank";
import { drawRound, formatLoss, formatShift, lossOf, parseDiff, parseShift, rankOf, rightAnswers, ROUND_BAD, ROUND_GOOD, ROUND_TOTAL, scoreShift, shiftClock, shiftImagePath, shiftResultPath, tokenize, type Choice } from "./game";

// Số giả ngẫu nhiên có hạt giống: test không phụ thuộc Math.random.
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}
const ids = (prs: readonly { id: string }[]) => prs.map((pr) => pr.id);

describe("night shift content", () => {
  it("Given the bank, Then 24 PRs: 14 bad and 10 good, with unique ids", () => {
    expect(BANK).toHaveLength(24);
    expect(BANK.filter((pr) => pr.isBad)).toHaveLength(14);
    expect(new Set(ids(BANK)).size).toBe(24);
  });

  it("Given the bank, Then 10 Java, 6 SQL, 5 JS/TS and 3 config, each kind with bad and good PRs", () => {
    const count = (kind: string, isBad: boolean) => BANK.filter((pr) => pr.kind === kind && pr.isBad === isBad).length;
    expect(["java", "sql", "js", "config"].map((kind) => [count(kind, true), count(kind, false)])).toEqual([[6, 4], [4, 2], [2, 3], [2, 1]]);
  });

  it.each(BANK)("Given $id, Then the diff is 3 to 9 short lines with a real change", (pr) => {
    const raw = pr.diff.replace(/^\n/, "").split("\n");
    expect(raw.length).toBeGreaterThanOrEqual(3);
    expect(raw.length).toBeLessThanOrEqual(9);
    for (const line of raw) {
      expect(line.length, line).toBeLessThanOrEqual(52);
      expect(line, "every line starts with a space, + or -").toMatch(/^([ +-]|$)/);
    }
    expect(raw.some((line) => /^[+-]/.test(line))).toBe(true);
  });

  it.each(BANK)("Given $id, Then vi and en are both written, short, and without exclamation marks or emoji", (pr) => {
    expect(pr.vi).not.toEqual(pr.en);
    for (const locale of locales) {
      const { title, outcome, why } = pr[locale];
      expect(title.length).toBeGreaterThan(10);
      expect(title.length, title).toBeLessThanOrEqual(60);
      expect(title, "a title has no full stop").not.toMatch(/\.$/);
      for (const text of [outcome, why]) {
        expect(text.length).toBeGreaterThan(20);
        expect(text.length, text).toBeLessThanOrEqual(140);
        expect(text).toMatch(/\.$/);
      }
      expect(`${title}${outcome}${why}`).not.toMatch(/!|\p{Extended_Pictographic}/u);
    }
  });

  it("Given losses, Then every bad PR costs more than blocking a good one", () => {
    for (const pr of BANK) {
      if (pr.isBad) expect(pr.loss).toBeGreaterThan(LATE_LOSS);
      else expect(pr.loss).toBe(LATE_LOSS);
    }
  });
});

describe("drawing a round", () => {
  it.each([1, 2, 3, 42, 2026])("Given seed %i, Then 10 different PRs: 6 bad and 4 good", (seed) => {
    const round = drawRound(seeded(seed));
    expect(new Set(ids(round)).size).toBe(ROUND_TOTAL);
    expect(round.filter((pr) => pr.isBad)).toHaveLength(ROUND_BAD);
    expect(round.filter((pr) => !pr.isBad)).toHaveLength(ROUND_GOOD);
  });

  it("Given a second shift, Then none of its PRs were in the first one", () => {
    const first = ids(drawRound(seeded(7)));
    const second = ids(drawRound(seeded(8), first));
    expect(second.filter((id) => first.includes(id))).toEqual([]);
  });

  it("Given everything was already seen, Then a full round is still drawn", () => {
    expect(drawRound(seeded(9), ids(BANK))).toHaveLength(ROUND_TOTAL);
  });

  it("Given many rounds, Then every PR of the bank gets its turn", () => {
    const random = seeded(3);
    const drawn = new Set(Array.from({ length: 60 }, () => ids(drawRound(random))).flat());
    expect(drawn.size).toBe(BANK.length);
  });
});

describe("scoring", () => {
  const round = drawRound(seeded(5));
  const all = (choice: Choice) => scoreShift(round, round.map(() => choice));

  it("Given a correct choice, Then no loss; Given a wrong one, Then the PR's own loss", () => {
    const bad = BANK.find((pr) => pr.isBad)!;
    const good = BANK.find((pr) => !pr.isBad)!;
    expect([lossOf(bad, "block"), lossOf(good, "merge")]).toEqual([0, 0]);
    expect([lossOf(bad, "merge"), lossOf(good, "block")]).toEqual([bad.loss, LATE_LOSS]);
  });

  it("Given a perfect shift, Then 10 right and nothing lost", () => {
    const result = scoreShift(round, round.map((pr) => (pr.isBad ? "block" : "merge")));
    expect(result).toEqual({ merged: 0, blocked: 0, loss: 0 });
    expect(rightAnswers(result)).toBe(10);
  });

  it("Given block everything or merge everything, Then neither is a good strategy", () => {
    expect(rightAnswers(all("block"))).toBe(6);
    expect(rightAnswers(all("merge"))).toBe(4);
    expect(all("block").loss).toBe(ROUND_GOOD * LATE_LOSS);
    expect(all("merge").loss).toBe(round.filter((pr) => pr.isBad).reduce((sum, pr) => sum + pr.loss, 0));
  });

  it("Given a shift in progress, Then only decided PRs count", () => {
    const first = round[0];
    expect(scoreShift(round, [first.isBad ? "merge" : "block"]).loss).toBe(first.loss);
    expect(scoreShift(round, [])).toEqual({ merged: 0, blocked: 0, loss: 0 });
  });

  it("Given each score, Then five ranks from best to worst", () => {
    expect(Array.from({ length: 11 }, (_, right) => rankOf(right))).toEqual(["favourite", "favourite", "favourite", "favourite", "rollback", "rollback", "careful", "careful", "awake", "awake", "off"]);
  });

  it("Given PRs handled, Then the clock goes from 22:00 to 06:00 past midnight", () => {
    expect([0, 1, 5, 10].map(shiftClock)).toEqual(["22:00", "22:48", "02:00", "06:00"]);
  });

  it("Given a loss, Then written in millions or billions of VND", () => {
    expect([0, 15, 1365, 1500].map((value) => formatLoss("vi", value))).toEqual(["0 đồng", "15 triệu", "1,365 tỷ", "1,5 tỷ"]);
    expect([0, 15, 1365, 1500].map((value) => formatLoss("en", value))).toEqual(["0 VND", "15M VND", "1.365B VND", "1.5B VND"]);
  });
});

describe("share link", () => {
  it("Given any shift that can be played, Then its link parses back to the same result", () => {
    const random = seeded(11);
    for (let i = 0; i < 400; i++) {
      const round = drawRound(random);
      const result = scoreShift(round, round.map(() => (random() < 0.5 ? "merge" : "block")));
      expect(parseShift(formatShift(result)), formatShift(result)).toEqual(result);
    }
  });

  it("Given a result, Then its paths hold only the three numbers", () => {
    expect(shiftResultPath("en", { merged: 1, blocked: 2, loss: 150 })).toBe("/en/share/night-shift/1-2-150/");
    expect(shiftImagePath("vi", { merged: 0, blocked: 0, loss: 0 })).toBe("/card/night-shift/vi/0-0-0");
  });

  it.each([
    ["a perfect score with a loss", "0-0-500"],
    ["an incident without a loss", "1-0-0"],
    ["a loss no single PR has", "1-0-121"],
    ["a loss far too large", "1-0-99999"],
    ["blocked PRs with the wrong late cost", "0-2-15"],
    ["more bad PRs than a shift has", "7-0-2000"],
    ["more good PRs than a shift has", "0-5-75"],
    ["a leading zero", "0-1-015"],
    ["a negative loss", "0-0--15"],
    ["a missing part", "0-0"],
    ["extra text", "0-0-0-hello"],
    ["markup", "0-0-<b>0</b>"],
    ["a trailing newline", "0-0-0\n"],
    ["the cover image name", "cover"],
    ["empty", ""],
  ])("Given %s, Then rejected", (_, value) => {
    expect(parseShift(value)).toBeNull();
  });
});

describe("diff rendering", () => {
  it("Given a diff, Then added, removed and unchanged lines without their marker", () => {
    expect(parseDiff("\n a\n-b\n+c")).toEqual([
      { kind: "same", text: "a" },
      { kind: "del", text: "b" },
      { kind: "add", text: "c" },
    ]);
  });

  it("Given every line of the bank, Then colouring never loses or changes a character", () => {
    for (const pr of BANK) {
      for (const line of parseDiff(pr.diff)) expect(tokenize(line.text, pr.kind).map((token) => token.text).join("")).toBe(line.text);
    }
  });
});
