import { describe, expect, it } from "vitest";
import { transferReason } from "@/features/admin/order-status";
import { isIndexable } from "@/features/access/gate";
import { cheaperFallback } from "@/features/pro/checkout-fallback";
import { shouldAutoCreate } from "@/features/pro/checkout-flow";
import { maxSteer } from "@/features/pro/checkout-max-steer";
import { isCoursePaid, regularLine } from "@/features/pro/course-offer";
import { courseAsPlan, type CourseOffer, type ProPlan, type ProStatus } from "@/features/pro/types";
import { chapterNumber, courseAccess, isCoursePath, isKnownCoursePath } from "./gate";
import { continueChapter, nextChapter, type ChapterInfo } from "./types";
import { AMOUNT, balanceOf, ledgerSum, OPENING, walletReducer, type Action } from "./wallet-demo";

const course: CourseOffer = { code: "COURSE_X", slug: "x", name: "X", priceVnd: 99_000, listPriceVnd: 149_000 };

describe("course gate", () => {
  it("Given the flag is not launched, Then guests and members without it get 404", () => {
    expect(courseAccess(null, "closed")).toBe("not_found");
    expect(courseAccess({ state: "valid", tier: "PRO" }, "closed")).toBe("not_found");
    expect(courseAccess({ state: "valid", course: true })).toBe("open");
  });
  it("Given a launch, Then guests browse, or sign in when it is for members only", () => {
    expect(courseAccess(null, "everyone")).toBe("open");
    expect(courseAccess(null, "members")).toBe("sign_in");
    expect(courseAccess(null, null)).toBe("unavailable");
  });
  it("Given an admin viewing as a member before launch, Then 404 like that member", () => {
    expect(courseAccess({ state: "valid", course: true, viewAs: "member" }, "closed")).toBe("not_found");
  });
  it("Given URLs, Then only the course and its chapters exist, and none is indexed", () => {
    expect(["/courses", "/courses/ewallet/1"].every(isCoursePath)).toBe(true);
    expect(isCoursePath("/courses-old")).toBe(false);
    expect(["/courses/ewallet", "/courses/ewallet/14"].every(isKnownCoursePath)).toBe(true);
    expect(["/courses", "/courses/x", "/courses/ewallet/0", "/courses/ewallet/1/2"].some(isKnownCoursePath)).toBe(false);
    expect(chapterNumber("01")).toBeNull();
    expect(isIndexable("/courses/ewallet/")).toBe(false);
  });
});

describe("chapters", () => {
  const chapter = (number: number, readable: boolean, done = false) => ({ number, readable, done }) as ChapterInfo;
  it("Given progress, Then continue at the first readable chapter not done", () => {
    expect(continueChapter([chapter(1, true, true), chapter(2, true), chapter(3, true)])?.number).toBe(2);
    expect(continueChapter([chapter(1, true, true), chapter(2, false)])?.number).toBe(1);
    expect(nextChapter([chapter(1, true), chapter(3, true)], 1)?.number).toBe(3);
  });
});

describe("wallet demo", () => {
  const run = (...actions: Action[]) => actions.reduce(walletReducer, OPENING);
  it("Given any presses, Then the ledger always sums to 0", () => {
    const wallet = run({ type: "transfer" }, { type: "resend", hasKey: false }, { type: "resend", hasKey: true }, { type: "transfer" });
    expect(ledgerSum(wallet)).toBe(0);
    expect(balanceOf(wallet, "lan")).toBe(OPENING.opening.lan - 3 * AMOUNT);
  });
  it("Given a resend, Then a key keeps one charge and no key charges again", () => {
    expect(run({ type: "transfer" }, { type: "resend", hasKey: true })).toMatchObject({ outcome: "deduped", charged: 1, transfers: 1 });
    expect(run({ type: "transfer" }, { type: "resend", hasKey: false })).toMatchObject({ outcome: "doubled", charged: 2 });
    expect(run({ type: "resend", hasKey: false })).toEqual(OPENING);
  });
  it("Given not enough money, Then nothing is written", () => {
    const wallet = run(...Array.from({ length: 12 }, (): Action => ({ type: "transfer" })));
    expect(wallet.outcome).toBe("empty");
    expect(balanceOf(wallet, "lan")).toBe(0);
  });
});

describe("course at checkout", () => {
  const pro: ProPlan = { code: "PRO_3M", name: "Pro", priceVnd: 59_000, months: 3, tier: "PRO" };
  const status = { tier: "PRO", bypass: false, paymentsEnabled: true, plans: [pro, courseAsPlan(course)], lifetime: true, order: null, course } as ProStatus;
  it("Given lifetime Pro, Then only an explicit course link creates the order", () => {
    expect(shouldAutoCreate(status, course.code, false, true, 0)).toBe(true);
    expect(shouldAutoCreate(status, course.code, false, false, 0)).toBe(false);
    expect(shouldAutoCreate(status, pro.code, false, true, 0)).toBe(false);
  });
  it("Given a course order or link, Then no Max or cheaper-plan offer gets in the way", () => {
    const max: ProPlan = { code: "MAX_3M", name: "Max", priceVnd: 149_000, months: 3, tier: "MAX" };
    const paid = { ...status, lifetime: false, maxVisible: true, plans: [pro, max], entitlement: { source: "PAYMENT", expiresAt: "2030-01-01T00:00:00Z" } } as ProStatus;
    expect(maxSteer({ status: paid, now: 0 })).not.toBeNull();
    expect(maxSteer({ status: paid, now: 0, requested: course.code })).toBeNull();
    const order = { plan: course.code, amountVnd: 149_000, status: "PENDING", tier: "COURSE" } as const;
    expect(cheaperFallback({ order, plans: [pro], now: 0 })).toBeNull();
    expect(cheaperFallback({ order: { ...order, tier: "MAX" }, plans: [pro], now: 0 })).not.toBeNull();
  });
  it("Given the order closed, Then paid only when the course is no longer offered", () => {
    expect(isCoursePaid(course, false, null)).toBe(true);
    expect(isCoursePaid(course, false, course)).toBe(false);
    expect(isCoursePaid(null, false, null)).toBe(false);
  });
  it("Given no early price, Then no regular price line", () => {
    expect(regularLine(course, "vi")).toBe("Giá thường 149.000đ");
    expect(regularLine({ ...course, priceVnd: 149_000 }, "vi")).toBeNull();
  });
  it("Given a second payment for an owned course, Then the admin sees that it needs a refund", () => {
    expect(transferReason("ALREADY_PAID", "en", "COURSE_OWNED")).toContain("refund");
  });
});
