import { describe, expect, it } from "vitest";
import { buildPayload, checkScreenshot, ErrorRing, safePagePath, SCREENSHOT_MAX_BYTES, scrub, validateForm, type FeedbackForm } from "./feedback";

const form = (patch: Partial<FeedbackForm> = {}): FeedbackForm => ({ kind: "BUG", message: "Bấm Chạy không thấy gì", steps: "", expected: "", email: "", ...patch });
const context = { url: "/x/", locale: "vi", viewport: "390x844", consoleErrors: [] };

describe("safePagePath: the page goes along without secrets", () => {
  it("Given tokens, codes and emails in the query, Then only harmless params stay", () => {
    expect(safePagePath("/reset-password/", "?token=abc&lang=vi")).toBe("/reset-password/?lang=vi");
    expect(safePagePath("/posts/", "?q=kafka&invite_token=x&ref=a%40b.co")).toBe("/posts/?q=kafka");
    expect(safePagePath("/me/", "")).toBe("/me/");
  });
});

describe("ErrorRing: last five console errors, scrubbed", () => {
  it("Given seven errors with an email and a JWT, Then the last five, one line each, no PII", () => {
    const ring = new ErrorRing();
    for (let i = 1; i <= 6; i++) ring.push(new Error(`boom ${i}`));
    ring.push("failed for me@mail.com with eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig\nsecond line");
    const items = ring.snapshot();
    expect(items).toHaveLength(5);
    expect(items[0]).toBe("Error: boom 3");
    expect(items[4]).toBe("failed for [email] with [token] second line");
  });

  it("scrub masks long token-like runs but keeps normal words", () => {
    expect(scrub("TypeError: Cannot read properties of undefined")).toBe("TypeError: Cannot read properties of undefined");
    expect(scrub("key abcdefghijklmnopqrstuvwxyz123456")).toBe("key [token]");
  });
});

describe("checkScreenshot: one PNG / JPEG / WebP image up to 2 MB", () => {
  it("Given allowed types under the limit, Then ok; otherwise the reason", () => {
    expect(checkScreenshot({ type: "image/png", size: 1000 })).toEqual({ ok: true });
    expect(checkScreenshot({ type: "image/webp", size: SCREENSHOT_MAX_BYTES })).toEqual({ ok: true });
    expect(checkScreenshot({ type: "image/gif", size: 10 })).toEqual({ ok: false, reason: "type" });
    expect(checkScreenshot({ type: "image/jpeg", size: SCREENSHOT_MAX_BYTES + 1 })).toEqual({ ok: false, reason: "size" });
  });
});

describe("validateForm", () => {
  it("Given a message under 10 characters (after trimming), over 2000, or a bad email, Then the error", () => {
    expect(validateForm(form({ message: "   ngắn   " }))).toBe("messageShort");
    expect(validateForm(form({ message: "x".repeat(2001) }))).toBe("messageLong");
    expect(validateForm(form({ email: "nope" }))).toBe("email");
    expect(validateForm(form({ email: "" }))).toBeNull();
    expect(validateForm(form({ email: "me@example.com" }))).toBeNull();
  });
});

describe("buildPayload", () => {
  it("Given the feedback tab, Then steps and expected are not sent even if typed", () => {
    const payload = buildPayload(form({ kind: "FEEDBACK", steps: "1. open", expected: "it works" }), context, null);
    expect(payload.steps).toBeUndefined();
    expect(payload.expected).toBeUndefined();
    expect(payload.screenshot).toBeUndefined();
  });

  it("Given the bug tab, Then trimmed fields, blank email dropped, screenshot attached", () => {
    const payload = buildPayload(form({ message: "  Lỗi trang trắng  ", steps: " /roadmap/ ", email: "  " }), context, "data:image/png;base64,AAA");
    expect(payload).toMatchObject({ kind: "BUG", message: "Lỗi trang trắng", steps: "/roadmap/", screenshot: "data:image/png;base64,AAA" });
    expect(payload.email).toBeUndefined();
  });
});
