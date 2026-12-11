import { describe, expect, it } from "vitest";
import { addDays, dayMinutes, daysLeft, interviewDateProblem, lockedQuestions, percentDone, todayOf, vietnamToday, withTick, type PlanView } from "./plan";

const plan: PlanView = {
  interviewDate: "2026-12-14",
  startDate: "2026-12-11",
  days: 3,
  today: 2,
  level: "middle",
  focusTopics: [],
  weakTopics: ["concurrency"],
  pro: false,
  total: 4,
  done: 1,
  plan: [
    { day: 1, date: "2026-12-11", items: [{ id: 1, kind: "notebook", topic: "jvm", notebook: "java-core", page: "jvm", locked: true, done: true }, { id: 2, kind: "question", topic: "jvm", slug: "a", access: "free", locked: false, done: false }] },
    { day: 2, date: "2026-12-12", items: [{ id: 3, kind: "question", topic: "jvm", slug: "b", access: "pro", locked: true, done: false }, { id: 4, kind: "question", topic: "jvm", slug: "c", access: "pro_only", locked: true, done: false }] },
    { day: 3, date: "2026-12-13", items: [] },
  ],
};

describe("vietnamToday", () => {
  it("given 18:00 UTC, when read in Vietnam, then it is already the next day", () => {
    expect(vietnamToday(new Date("2026-12-11T18:00:00Z"))).toBe("2026-12-12");
    expect(vietnamToday(new Date("2026-12-11T16:59:00Z"))).toBe("2026-12-11");
  });
});

describe("interviewDateProblem", () => {
  it("given today, tomorrow, 30 and 31 days away, then only 1–30 days pass", () => {
    expect(interviewDateProblem("", "2026-12-11")).toBe("missing");
    expect(interviewDateProblem("2026-12-11", "2026-12-11")).toBe("tooSoon");
    expect(interviewDateProblem("2026-12-12", "2026-12-11")).toBeNull();
    expect(interviewDateProblem(addDays("2026-12-11", 30), "2026-12-11")).toBeNull();
    expect(interviewDateProblem(addDays("2026-12-11", 31), "2026-12-11")).toBe("tooFar");
  });

  it("given a month end, when adding days, then the calendar rolls over", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("withTick", () => {
  it("given an item ticked, then it is done and the count follows", () => {
    const next = withTick(plan, 2, true);
    expect(next.done).toBe(2);
    expect(next.plan[0].items[1].done).toBe(true);
    expect(withTick(next, 1, false).done).toBe(1);
    expect(plan.done).toBe(1);
  });
});

describe("plan summaries", () => {
  it("given a plan, then today, minutes, locked questions, percent and days left", () => {
    expect(todayOf(plan)?.day).toBe(2);
    expect(dayMinutes(plan.plan[0])).toBe(15);
    expect(lockedQuestions(plan)).toBe(2);
    expect(percentDone(plan)).toBe(25);
    expect(daysLeft(plan, "2026-12-11")).toBe(3);
  });
});
