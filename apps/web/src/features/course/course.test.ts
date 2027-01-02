import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { transferReason } from "@/features/admin/order-status";
import { isIndexable } from "@/features/access/gate";
import { cheaperFallback } from "@/features/pro/checkout-fallback";
import { maxSteer } from "@/features/pro/checkout-max-steer";
import { isCoursePaid, regularLine } from "@/features/pro/course-offer";
import { courseAsPlan, coursesFor, type CourseOffer, type ProPlan, type ProStatus } from "@/features/pro/types";
import { courseContent } from "./catalog";
import { groupChapters, lessonCount, parseMinutes, totalHours } from "./curriculum";
import { chapterNumber, COURSE_SLUGS, courseAccess, isCoursePath, isIndexableCourse, isKnownCoursePath } from "./gate";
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
  it("Given URLs, Then only the list, the setup page, known courses and their chapters exist", () => {
    expect(["/courses", "/courses/ewallet/1"].every(isCoursePath)).toBe(true);
    expect(isCoursePath("/courses-old")).toBe(false);
    expect(["/courses", "/courses/setup", "/courses/ewallet", "/courses/ewallet/14", "/courses/enterprise/9", "/courses/sql/12", "/courses/security/10", "/courses/kafka-redis/12", "/courses/spring-ai/10", "/courses/git/10", "/courses/review/6"].every(isKnownCoursePath)).toBe(true);
    expect(["/courses/setup/1", "/courses/x", "/courses/ewallet/0", "/courses/ewallet/1/2"].some(isKnownCoursePath)).toBe(false);
    expect(chapterNumber("01")).toBeNull();
    expect(isIndexable("/courses/ewallet/")).toBe(true);
    expect(["/courses", "/courses/setup", "/courses/git", "/courses/ewallet/1"].every(isIndexableCourse)).toBe(true);
    expect(["/courses/ewallet/2", "/courses/git/10", "/courses/x"].some(isIndexableCourse)).toBe(false);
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

describe("catalog", () => {
  it("Given every course, Then vi and en declare the same parts, in order and without a gap", () => {
    for (const slug of COURSE_SLUGS) {
      const [vi, en] = (["vi", "en"] as const).map((locale) => courseContent(slug, locale));
      expect(vi.parts.map(({ from, to }) => [from, to])).toEqual(en.parts.map(({ from, to }) => [from, to]));
      vi.parts.forEach((part, index) => expect(part.from).toBe(index === 0 ? 1 : vi.parts[index - 1].to + 1));
      expect(vi.product?.figures.length).toBe(en.product?.figures.length);
    }
  });
  it("Given the list, Then every course has its own picture colour", () => {
    for (const locale of ["vi", "en"] as const) expect(new Set(COURSE_SLUGS.map((slug) => courseContent(slug, locale).tint)).size).toBe(COURSE_SLUGS.length);
  });
  it("Given a logo or a picture, Then its file is in public", () => {
    for (const slug of COURSE_SLUGS) {
      const { parts, product } = courseContent(slug, "vi");
      const files = [...parts.flatMap((part) => part.logos.map((logo) => `/icons/logos/${logo.file}.svg`)), ...(product?.figures ?? []).flatMap((figure) => (figure.kind === "image" ? [figure.light, figure.dark] : []))];
      expect(files.filter((file) => !existsSync(join(process.cwd(), "public", file)))).toEqual([]);
    }
  });
});

describe("curriculum", () => {
  const chapter = (number: number, duration = "3–4 giờ", lessons = 2) => ({ number, duration, lessons: Array.from({ length: lessons }, (_, i) => `Mục ${i}`) }) as ChapterInfo;
  it("Given 14 chapters, Then every one is in exactly one part, in order", () => {
    const all = Array.from({ length: 14 }, (_, i) => chapter(i + 1));
    const parts = groupChapters(all, courseContent("ewallet", "vi").parts);
    expect(parts.map((part) => part.chapters.length)).toEqual([5, 3, 3, 3]);
    expect(parts.flatMap((part) => part.chapters)).toEqual(all);
    expect(groupChapters([...all, chapter(15)], courseContent("ewallet", "vi").parts).at(-1)?.chapters).toHaveLength(4);
  });
  it("Given only the first chapters, Then parts without a chapter are not shown", () => {
    expect(groupChapters([chapter(1), chapter(2)], courseContent("ewallet", "en").parts)).toHaveLength(1);
    expect(groupChapters([], courseContent("ewallet", "en").parts)).toEqual([]);
  });
  it("Given durations, Then hours add up, and one unreadable duration hides the total", () => {
    expect(totalHours([chapter(1, "2–3 giờ"), chapter(2, "4 giờ")])).toEqual({ min: 6, max: 7 });
    expect(totalHours([chapter(1), chapter(2, "một buổi")])).toBeNull();
    expect(totalHours([])).toBeNull();
  });
  it("Given a duration in minutes, Then the range reads the same in both languages, and hours are left alone", () => {
    expect(parseMinutes("30 đến 45 phút")).toBe("30–45");
    expect(parseMinutes("40 phút")).toBe("40");
    expect(parseMinutes("3–4 giờ")).toBeNull();
  });
  it("Given an API without lessons yet, Then the count is 0", () => {
    expect(lessonCount([chapter(1), chapter(2, "3 giờ", 3)])).toBe(5);
    expect(lessonCount([{ number: 1 } as ChapterInfo])).toBe(0);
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
  it("Given two paid courses, Then the API list is used, and an older API with one course still works", () => {
    const other = { ...course, code: "COURSE_Y", slug: "y" };
    expect(coursesFor({ course, courses: [course, other] })).toEqual([course, other]);
    expect(coursesFor({ course })).toEqual([course]);
    expect(coursesFor({ course: null })).toEqual([]);
    expect(coursesFor(null)).toEqual([]);
  });
  it("Given no early price, Then no regular price line", () => {
    expect(regularLine(course, "vi")).toBe("Giá thường 149.000đ");
    expect(regularLine({ ...course, priceVnd: 149_000 }, "vi")).toBeNull();
  });
  it("Given a second payment for an owned course, Then the admin sees that it needs a refund", () => {
    expect(transferReason("ALREADY_PAID", "en", "COURSE_OWNED")).toContain("refund");
  });
});
