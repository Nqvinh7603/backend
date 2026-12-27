import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BasicsCta } from "./basics-cta";
import { QUICK_BASICS_MAX, QUICK_TOTAL, quickNeedsBasics } from "./quick";
import { BASICS_MAX_SCORE, needsBasics } from "./scoring";

// Bốn lựa chọn mỗi câu: đoán bừa đúng trung bình một phần tư.
const GUESSING = 1 / 4;

describe("low score → learn from zero", () => {
  it("Given the full test, Then scores under the limit are invited to the basics and the limit itself is not", () => {
    expect(needsBasics(0)).toBe(true);
    expect(needsBasics(BASICS_MAX_SCORE - 1)).toBe(true);
    expect(needsBasics(BASICS_MAX_SCORE)).toBe(false);
    expect(needsBasics(100)).toBe(false);
  });

  it("Given the quick test, Then the limit itself is still invited and one more right answer is not", () => {
    expect(quickNeedsBasics(0)).toBe(true);
    expect(quickNeedsBasics(QUICK_BASICS_MAX)).toBe(true);
    expect(quickNeedsBasics(QUICK_BASICS_MAX + 1)).toBe(false);
    expect(quickNeedsBasics(QUICK_TOTAL)).toBe(false);
  });

  it("Given somebody who only guesses, Then both tests send them to the basics", () => {
    expect(needsBasics(100 * GUESSING)).toBe(true);
    expect(quickNeedsBasics(QUICK_TOTAL * GUESSING)).toBe(true);
  });

  it("Given the invitation, Then its one link opens the path from zero in the reader's language", () => {
    expect(renderToStaticMarkup(<BasicsCta locale="vi" />)).toMatch(/href="\/roadmap\/?"/);
    expect(renderToStaticMarkup(<BasicsCta locale="en" />)).toMatch(/href="\/en\/roadmap\/?"/);
  });
});
