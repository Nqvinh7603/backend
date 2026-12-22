import { describe, expect, it } from "vitest";
import { welcomeStrings } from "@/features/activation/welcome-strings";
import { sessionStrings } from "@/features/activation/session-strings";
import { isMailOn, supportsMailSwitch } from "./marketing";

describe("study and offer mail", () => {
  it("Given a member who was never asked or once agreed, Then mail is on", () => {
    expect(isMailOn({ marketingConsentAt: null, marketingOptOutAt: null })).toBe(true);
    expect(isMailOn({ marketingConsentAt: "2026-12-05T00:00:00Z", marketingOptOutAt: null })).toBe(true);
  });

  it("Given a member who turned it off, Then mail is off", () => {
    expect(isMailOn({ marketingConsentAt: null, marketingOptOutAt: "2026-12-05T00:00:00Z" })).toBe(false);
  });

  it("Given a guest or an API without the fields, Then there is no switch and no promise", () => {
    for (const me of [null, undefined, {}]) {
      expect(supportsMailSwitch(me)).toBe(false);
      expect(isMailOn(me)).toBe(false);
    }
  });

  it("Given mail is off, When the first session ends, Then the page does not promise a reminder", () => {
    const vi = welcomeStrings("vi");
    const en = welcomeStrings("en");
    for (const done of [0, 1]) {
      expect(vi.planLead(done, 3, true)).toContain("mai SteelReed nhắc ôn đúng lúc");
      expect(vi.planLead(done, 3, false)).not.toMatch(/SteelReed nhắc|email/);
      expect(en.planLead(done, 3, true)).toMatch(/emails you/);
      expect(en.planLead(done, 3, false)).not.toMatch(/emails|reminds/);
    }
    expect(sessionStrings("vi").doneBody(true)).toContain("nhắc");
    expect(sessionStrings("vi").doneBody(false)).not.toContain("nhắc");
    expect(sessionStrings("en").doneBody(false)).not.toMatch(/emails|reminds/);
  });
});
