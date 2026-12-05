import { describe, expect, it } from "vitest";
import { activeFilterCount, addDays, dueState, EMPTY_FILTER, fold, matchesFilter } from "./filter";
import { parseImport } from "./import-dialog";
import type { CardSummary } from "./types";

const today = "2026-12-05";
const card = (extra: Partial<CardSummary>): CardSummary => ({
  id: 1, listId: 1, title: "Phỏng vấn Spring", cover: null, startDate: null, dueDate: null, done: false, archived: false, hasDescription: false, checkDone: 0, checkTotal: 0, comments: 0, labelIds: [], createdAt: "x", ...extra,
});

describe("dueState (badge colour)", () => {
  it("overdue red, due within a day amber, done green, later plain, none null", () => {
    expect(dueState(card({ dueDate: "2026-12-04" }), today)).toBe("overdue");
    expect(dueState(card({ dueDate: "2026-12-05" }), today)).toBe("soon");
    expect(dueState(card({ dueDate: "2026-12-06" }), today)).toBe("soon");
    expect(dueState(card({ dueDate: "2026-12-20" }), today)).toBe("later");
    expect(dueState(card({ dueDate: "2026-12-01", done: true }), today)).toBe("done");
    expect(dueState(card({}), today)).toBeNull();
  });
  it("addDays crosses months", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("matchesFilter", () => {
  it("Given no filter, Then every card matches", () => {
    expect(matchesFilter(card({}), EMPTY_FILTER, today)).toBe(true);
    expect(activeFilterCount(EMPTY_FILTER)).toBe(0);
  });
  it("Keyword ignores case and Vietnamese accents", () => {
    expect(fold("Phỏng Vấn Đường")).toBe("phong van duong");
    expect(matchesFilter(card({}), { ...EMPTY_FILTER, text: "phong van" }, today)).toBe(true);
    expect(matchesFilter(card({}), { ...EMPTY_FILTER, text: "kafka" }, today)).toBe(false);
  });
  it("Labels are OR-ed; label and due groups are AND-ed", () => {
    const filter = { labels: [1, 2], due: ["overdue" as const], text: "" };
    expect(activeFilterCount(filter)).toBe(3);
    expect(matchesFilter(card({ labelIds: [2], dueDate: "2026-12-01" }), filter, today)).toBe(true);
    expect(matchesFilter(card({ labelIds: [2], dueDate: "2026-12-30" }), filter, today)).toBe(false);
    expect(matchesFilter(card({ labelIds: [3], dueDate: "2026-12-01" }), filter, today)).toBe(false);
  });
  it("Due filters: next 7 days, no date, done", () => {
    expect(matchesFilter(card({ dueDate: "2026-12-12" }), { ...EMPTY_FILTER, due: ["week"] }, today)).toBe(true);
    expect(matchesFilter(card({ dueDate: "2026-12-13" }), { ...EMPTY_FILTER, due: ["week"] }, today)).toBe(false);
    expect(matchesFilter(card({}), { ...EMPTY_FILTER, due: ["none"] }, today)).toBe(true);
    expect(matchesFilter(card({ done: true, dueDate: "2026-12-01" }), { ...EMPTY_FILTER, due: ["done"] }, today)).toBe(true);
  });
});

describe("parseImport", () => {
  it("accepts {lists:[…]} and rejects anything else", () => {
    expect(parseImport('{"lists":[{"title":"A","cards":[{"title":"x"}]}]}')?.lists[0].title).toBe("A");
    expect(parseImport("{}")).toBeNull();
    expect(parseImport("not json")).toBeNull();
    expect(parseImport('{"lists":"no"}')).toBeNull();
  });
});
