import { describe, expect, it } from "vitest";
import { consentCookie, consentStatus, dailyBarDue, dayKey, offerOptInVisible, optInRequest, optInVisible, promptRequest, shouldShowPrompt, supportsConsent } from "./marketing";

describe("marketing consent", () => {
  it("Given the reminder prompt, When Bật is pressed, Then consent is stored with source prompt; When Không, Then only a 7-day snooze", () => {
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

describe("weekly-question opt-in", () => {
  const member = { id: 7, marketingPrompt: true, marketingConsentAt: null, marketingOptOutAt: null };

  it("Given each placement, When Đồng ý is pressed, Then consent is sent with that placement's source", () => {
    for (const source of ["level_test", "ai_grade", "otto", "daily"] as const) {
      expect(optInRequest("accept", source)).toEqual({ path: "/me/marketing", method: "PUT", body: { consent: true, source } });
    }
  });

  it("Given Để sau, Then only the server-side snooze is called, never an opt-out or a consent", () => {
    expect(optInRequest("decline", "otto")).toEqual({ path: "/me/marketing/dismiss", method: "POST" });
  });

  it("Given a signed-in member without consent, opt-out or snooze, Then the prompt shows", () => {
    expect(optInVisible(member, member, false)).toBe(true);
  });

  it("Given a guest, Then the prompt never shows", () => {
    expect(optInVisible(null, null, false)).toBe(false);
  });

  it("Given a member who opted out, consented or snoozed (server says no), Then it stays hidden", () => {
    const answered = { ...member, marketingPrompt: false, marketingOptOutAt: "2026-12-10T00:00:00Z" };
    expect(optInVisible(answered, answered, false)).toBe(false);
  });

  it("Given an answer in another placement during this visit, Then every placement hides", () => {
    expect(optInVisible(member, member, true)).toBe(false);
  });

  it("Given the owner viewing as another member, Then the prompt never answers for them", () => {
    expect(optInVisible({ id: 8 }, member, false)).toBe(false);
  });

  it("Given the daily bar, Then it shows once per day, never with a site banner and never on the home page", () => {
    expect(dailyBarDue(null, "2026-12-13", false, false)).toBe(true);
    expect(dailyBarDue("2026-12-12", "2026-12-13", false, false)).toBe(true);
    expect(dailyBarDue("2026-12-13", "2026-12-13", false, false)).toBe(false);
    expect(dailyBarDue(null, "2026-12-13", true, false)).toBe(false);
    expect(dailyBarDue(null, "2026-12-13", false, true)).toBe(false);
  });

  it("Given a local date, Then the day key is YYYY-MM-DD", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
