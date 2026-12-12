import { describe, expect, it } from "vitest";
import { attemptsPath, bankQuery, codeState, discriminationLabel, hasBankFilters, pickShare, readBankView, readQuestionParam, hasAttemptFilters, optionLetter, rangeDays, rangeQuery, readAttemptParam, readAttemptsView, readRange, shownIndex, topicLabel } from "./level-test-admin";

const params = (query: string) => new URLSearchParams(query);

describe("overview range", () => {
  it("Given no ?range, Then the last 30 days; an unknown value falls back too", () => {
    expect(readRange(params(""))).toBe("30d");
    expect(readRange(params("range=nope"))).toBe("30d");
    expect(readRange(params("range=7d"))).toBe("7d");
  });

  it("Given 7 days ending today (Vietnam), Then from is six days before and both ends count", () => {
    expect(rangeDays("7d", "2026-12-11")).toEqual({ from: "2026-12-05", to: "2026-12-11" });
    expect(rangeDays("30d", "2026-12-11")).toEqual({ from: "2026-11-12", to: "2026-12-11" });
    expect(rangeQuery("7d", "2026-12-11")).toBe("?from=2026-12-05&to=2026-12-11");
  });

  it("Given all, Then no range and no query", () => {
    expect(rangeDays("all", "2026-12-11")).toBeNull();
    expect(rangeQuery("all", "2026-12-11")).toBe("");
  });
});

describe("attempts filters in the URL", () => {
  it("Given no filters, Then every attempt, 50 a page, newest first", () => {
    const view = readAttemptsView(params(""));
    expect(hasAttemptFilters(view)).toBe(false);
    expect(attemptsPath(view)).toBe("/admin/level-test/attempts?page=0&size=50");
  });

  it("Given level, verified, flagged, tier, dates and a search, Then each one reaches the API", () => {
    const view = readAttemptsView(params("q=+an@x.com+&level=senior&verified=no&flagged=yes&tier=pro&status=done&from=2026-12-01&to=2026-12-11&page=3&size=25"));
    expect(hasAttemptFilters(view)).toBe(true);
    const request = new URLSearchParams(attemptsPath(view).split("?")[1]);
    expect(Object.fromEntries(request)).toEqual({ page: "2", size: "25", q: "an@x.com", level: "senior", verified: "no", flagged: "true", tier: "pro", status: "done", from: "2026-12-01", to: "2026-12-11" });
  });

  it("Given hand-typed junk, Then it is ignored", () => {
    const view = readAttemptsView(params("level=expert&flagged=maybe&from=12/01/2026"));
    expect(view.level).toBe("all");
    expect(view.flagged).toBe("all");
    expect(view.from).toBe("");
  });

  it("Given ?attempt=, Then a positive id or null", () => {
    expect(readAttemptParam(params("attempt=42"))).toBe(42);
    expect(readAttemptParam(params("attempt=-1"))).toBeNull();
    expect(readAttemptParam(params("attempt=abc"))).toBeNull();
    expect(readAttemptParam(params(""))).toBeNull();
  });
});

describe("answers in the shown order", () => {
  it("Given options shown as [2,0,3,1], Then the original option 3 was shown third (C)", () => {
    expect(shownIndex([2, 0, 3, 1], 3)).toBe(2);
    expect(optionLetter(shownIndex([2, 0, 3, 1], 3))).toBe("C");
  });

  it("Given no pick (skipped or timed out), Then a dash", () => {
    expect(shownIndex([2, 0, 3, 1], null)).toBeNull();
    expect(optionLetter(null)).toBe("—");
  });
});

describe("round 2 state", () => {
  it("Given no coding problem, Then none; a problem without a result while coding, Then open; else tests passed", () => {
    expect(codeState({ codeProblem: null, codePassed: null, codeTotal: null, codeScore: null, status: "done" })).toEqual({ kind: "none" });
    expect(codeState({ codeProblem: "p", codePassed: null, codeTotal: null, codeScore: null, status: "coding" })).toEqual({ kind: "open" });
    expect(codeState({ codeProblem: "p", codePassed: 3, codeTotal: 4, codeScore: 75, status: "done" })).toEqual({ kind: "done", passed: 3, total: 4, score: 75 });
  });
});

describe("topic labels", () => {
  it("Given a known topic, Then its name; an unknown one stays as is", () => {
    expect(topicLabel("jpa-hibernate")).toBe("JPA / Hibernate");
    expect(topicLabel("devops")).toBe("devops");
  });
});

describe("question bank filters in the URL", () => {
  it("Given no filters, Then every attempt counts, problems first, 50 a page", () => {
    const view = readBankView(params(""));
    expect(view.range).toBe("all");
    expect(view.sort).toBe("problem");
    expect(hasBankFilters(view)).toBe(false);
    expect(bankQuery(view, "2026-12-12")).toBe("page=0&size=50");
  });

  it("Given filters, a range and a sort, Then the API gets each one; unknown values fall back to all", () => {
    const view = readBankView(params("range=7d&q= hashmap &topic=jvm&level=mid&status=disabled&flag=problem&sort=correct&page=2"));
    expect(hasBankFilters(view)).toBe(true);
    expect(bankQuery(view, "2026-12-12")).toBe("page=1&size=50&from=2026-12-06&to=2026-12-12&q=hashmap&topic=jvm&level=mid&status=disabled&flag=problem&sort=correct");
    const odd = readBankView(params("topic=devops&level=middle&flag=bad&sort=nope"));
    expect([odd.topic, odd.level, odd.flag, odd.sort]).toEqual(["all", "all", "all", "problem"]);
  });

  it("Given ?question, Then only a slug-shaped value opens the sheet", () => {
    expect(readQuestionParam(params("question=jvm-gc-roots"))).toBe("jvm-gc-roots");
    expect(readQuestionParam(params("question=../x"))).toBeNull();
    expect(readQuestionParam(params(""))).toBeNull();
  });
});

describe("question bank numbers", () => {
  it("Given picks per option, Then each share of all picks, 0 when nobody picked", () => {
    expect(pickShare([1, 0, 0, 3], 3)).toBe(75);
    expect(pickShare([0, 0, 0, 0], 2)).toBe(0);
  });

  it("Given a discrimination, Then two decimals in the page language, blank when unknown", () => {
    expect(discriminationLabel(0.35, "vi")).toBe("0,35");
    expect(discriminationLabel(-0.1, "en")).toBe("-0.10");
    expect(discriminationLabel(null, "vi")).toBe("—");
  });
});
