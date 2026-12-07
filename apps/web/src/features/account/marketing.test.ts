import { describe, expect, it } from "vitest";
import { consentCookie, consentStatus, offerOptInVisible, promptRequest, shouldShowPrompt, supportsConsent } from "./marketing";

describe("marketing consent", () => {
  it("Given the reminder prompt, When Bật is pressed, Then consent is stored with source prompt; When Không, Then only a 30-day snooze", () => {
    expect(promptRequest("accept")).toEqual({ path: "/me/marketing", method: "PUT", body: { consent: true, source: "prompt" } });
    expect(promptRequest("decline")).toEqual({ path: "/me/marketing/dismiss", method: "POST" });
  });

  it("Given the prompt was answered, When the server reloads me, Then the prompt is hidden", () => {
    expect(shouldShowPrompt({ marketingPrompt: true, marketingConsentAt: null })).toBe(true);
    expect(shouldShowPrompt({ marketingPrompt: false, marketingConsentAt: "2026-12-07T12:00:00Z", marketingConsentSource: "prompt" })).toBe(false);
  });

  it("Given the box ticked, When the Google button is clicked, Then a 10-minute cookie is set", () => {
    expect(consentCookie(true, true)).toBe("sr_mc=1; Max-Age=600; Path=/; SameSite=Lax; Secure");
  });

  it("Given the box unticked, Then the cookie is deleted", () => {
    expect(consentCookie(false, false)).toBe("sr_mc=; Max-Age=0; Path=/; SameSite=Lax");
  });

  it("Given an old API without the prompt field, Then the card never shows", () => {
    expect(shouldShowPrompt({})).toBe(false);
    expect(shouldShowPrompt(null)).toBe(false);
    expect(shouldShowPrompt({ marketingPrompt: false })).toBe(false);
    expect(shouldShowPrompt({ marketingPrompt: true })).toBe(true);
  });

  it("Given the consent fields, Then the status is consented, opted out or not asked", () => {
    expect(consentStatus({ marketingConsentAt: "2026-12-01T00:00:00Z", marketingOptOutAt: null })).toBe("consented");
    expect(consentStatus({ marketingConsentAt: null, marketingOptOutAt: "2026-12-01T00:00:00Z" })).toBe("optedOut");
    expect(consentStatus({ marketingConsentAt: null, marketingOptOutAt: null })).toBe("unasked");
  });

  it("Given an old API row, Then the newsletter flag stands in for consent", () => {
    expect(consentStatus({ newsletter: true })).toBe("consented");
    expect(consentStatus({ newsletter: false })).toBe("unasked");
    expect(supportsConsent({ notifyNewPosts: true } as never)).toBe(false);
    expect(supportsConsent({ marketingConsentAt: null })).toBe(true);
  });
});

describe("offerOptInVisible", () => {
  it("Given a member who has not answered, Then the discount-code line shows", () => {
    expect(offerOptInVisible({ marketingConsentAt: null, marketingOptOutAt: null })).toBe(true);
  });
  it("Given a member who consented or declined, or an old API, Then it stays hidden", () => {
    expect(offerOptInVisible({ marketingConsentAt: "2026-12-05T00:00:00Z", marketingOptOutAt: null })).toBe(false);
    expect(offerOptInVisible({ marketingConsentAt: null, marketingOptOutAt: "2026-12-05T00:00:00Z" })).toBe(false);
    expect(offerOptInVisible({})).toBe(false);
    expect(offerOptInVisible(null)).toBe(false);
  });
});
