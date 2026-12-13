import { describe, expect, it } from "vitest";
import { answersLeft, cardState, hasUpsell, type CardInput } from "./card";
import type { Status } from "./model";

const status = (overrides: Partial<Status> = {}): Status => ({ configured: true, paused: false, tier: "FREE", answersUsed: 0, answersLimit: 2, questions: 2, maxAnswerChars: 1500, ...overrides });
const member = (overrides: Partial<CardInput> = {}): CardInput => ({ variant: "member", isLoading: false, isSignedIn: true, flagOn: true, status: status(), statusFailed: false, access: "free", ...overrides });

describe("AI grading card on a question page", () => {
  it("given a guest on the preview page, when AI grading is launched for members, then it shows the sign-in CTA", () => {
    expect(cardState({ ...member(), variant: "guest", launchedForMembers: true, isSignedIn: false })).toBe("guest");
  });

  it("given a guest, when the launch is unknown or not for members, then it reserves space then hides", () => {
    expect(cardState({ ...member(), variant: "guest", launchedForMembers: undefined })).toBe("loading");
    expect(cardState({ ...member(), variant: "guest", launchedForMembers: false })).toBe("hidden");
  });

  it("given a member with the flag and quota, when the status arrives, then the form is ready", () => {
    expect(cardState(member())).toBe("ready");
  });

  it("given the session or status still loading, then the card keeps its place", () => {
    expect(cardState(member({ isLoading: true }))).toBe("loading");
    expect(cardState(member({ status: null }))).toBe("loading");
  });

  it("given the flag is off for the member, then the card is hidden", () => {
    expect(cardState(member({ flagOn: false }))).toBe("hidden");
  });

  it("given AI grading is paused, not configured or its status failed, then the card is hidden", () => {
    expect(cardState(member({ status: status({ paused: true }) }))).toBe("hidden");
    expect(cardState(member({ status: status({ configured: false }) }))).toBe("hidden");
    expect(cardState(member({ status: null, statusFailed: true }))).toBe("hidden");
  });

  it("given a Free member on a Pro question, then it offers Pro instead of a form (the API refuses it)", () => {
    expect(cardState(member({ access: "pro" }))).toBe("proQuestion");
    expect(cardState(member({ access: "pro_only" }))).toBe("proQuestion");
    expect(cardState(member({ access: "pro", status: status({ tier: "PRO", answersLimit: 10 }) }))).toBe("ready");
  });

  it("given today's gradings are used, then it is exhausted with an upsell except on Max", () => {
    const used = status({ answersUsed: 2 });
    expect(cardState(member({ status: used }))).toBe("exhausted");
    expect(hasUpsell("exhausted", "FREE")).toBe(true);
    expect(hasUpsell("exhausted", "PRO")).toBe(true);
    expect(hasUpsell("exhausted", "MAX")).toBe(false);
    expect(hasUpsell("ready", "FREE")).toBe(false);
  });

  it("shows the remaining quota, never below zero", () => {
    expect(answersLeft(status({ answersUsed: 1 }))).toBe(1);
    expect(answersLeft(status({ answersUsed: 5 }))).toBe(0);
  });
});
