import { describe, expect, it } from "vitest";
import { DESCRIPTION_MAX } from "@/lib/seo";
import { mentorStages } from "./stages";
import { mentorStrings } from "./strings";

// Mọi chữ người xem đọc được trên trang, trừ code trong tờ giấy.
function words(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(words) : [];
}
const page = (locale: "vi" | "en") => [...words(mentorStrings(locale)), ...mentorStages(locale).flatMap(({ title, points, end, free, sheet }) => [title, ...points, end, free.label, sheet.ask, sheet.answer])];
const shape = (value: unknown): unknown => (typeof value === "string" ? "text" : Array.isArray(value) ? value.map(shape) : Object.fromEntries(Object.entries(value as object).map(([key, inner]) => [key, shape(inner)])));

describe.each(["vi", "en"] as const)("mentorStrings(%s)", (locale) => {
  const all = page(locale);
  const text = all.join("\n");

  // Chủ dự án chưa chốt các điều này và không muốn nêu trình độ của người kèm (23/12/2026).
  it("Given what is not decided, Then the page names no price, number of places, start date, level or years of experience", () => {
    expect(text).not.toMatch(/\d[\d.,]*\s?(đ|k|vnd|usd|triệu|nghìn)(?![\p{L}\d])|\$\s?\d/iu);
    expect(text).not.toMatch(/còn \d+ (chỗ|suất)|\d+ (chỗ|suất|slot|spots?|places|seats)|khai giảng|sắp hết chỗ|places left/i);
    expect(text).not.toMatch(/\d{1,2}\/\d{1,2}|(tháng|năm) 20\d\d|20\d\d/);
    expect(text).not.toMatch(/\b(junior|middle|senior|lead(?!s)|staff engineer|principal)\b/i);
    expect(text).not.toMatch(/năm kinh nghiệm|năm trong nghề|years? of experience|\d+\+? years/i);
  });

  it("Given the question about a guarantee, Then the answer starts with no", () => {
    const [question, answer] = mentorStrings(locale).faq[3];
    expect(question).toMatch(/cam kết|guarantee/i);
    expect(answer).toMatch(/^(Không|No)\./);
  });

  it("Given the question about the fee, Then it says it is agreed after the talk", () => {
    const [question, answer] = mentorStrings(locale).faq[0];
    expect(question).toMatch(/học phí|cost/i);
    expect(answer).toMatch(/thống nhất|agree/i);
  });

  it("Given the site's writing rules, Then there is no exclamation mark, and titles, labels and buttons end without a period", () => {
    expect(text).not.toContain("!");
    const t = mentorStrings(locale);
    const short = [t.apply, t.seeWeeks, t.weeksTitle, t.startTitle, t.faqTitle, t.form.title, t.form.send, t.form.sentTitle, t.form.sentNextLink, t.form.again, ...t.start.map(([title]) => title), ...mentorStages(locale).flatMap(({ title, end, free }) => [title, end, free.label])];
    for (const label of short) expect(label).not.toMatch(/\.$/);
  });

  it("Given a search result, Then the description fits without being cut", () => {
    expect(mentorStrings(locale).metaDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("Given the received message, Then it has a place for the address", () => {
    expect(mentorStrings(locale).form.sentBody.split("{email}")).toHaveLength(2);
  });
});

it("Given both languages, Then they say the same things: same keys, same number of steps and questions", () => {
  expect(shape(mentorStrings("en"))).toEqual(shape(mentorStrings("vi")));
});
