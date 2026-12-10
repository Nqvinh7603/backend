import { describe, expect, it } from "vitest";
import { isFirstSignIn, loginTarget, onboardingGate, onboardingPath, postAuthRedirect, withNextHref } from "./post-auth";

const input = (over: Partial<Parameters<typeof postAuthRedirect>[0]> & { query?: string } = {}) => {
  const { query = "", ...rest } = over;
  return { path: "/", isEnglish: false, hasSession: true, nextCookie: null, search: new URLSearchParams(query), ...rest };
};

describe("post-auth redirect", () => {
  it("Given a returning user on home with a remembered page, Then back to that page", () => {
    expect(postAuthRedirect(input({ nextCookie: "/practice/sql/wallet-count-per-user/" }))).toBe("/practice/sql/wallet-count-per-user/");
  });

  // Root cause of 70/118 sign-ups never seeing the welcome step: the remembered page used to win over it.
  it("Given a FIRST sign-in with a remembered page, Then the onboarding flow first, carrying that page as ?next=", () => {
    expect(postAuthRedirect(input({ nextCookie: "/architecture/kafka-consumer-group/", query: "welcome=1" }))).toBe("/welcome/?next=%2Farchitecture%2Fkafka-consumer-group%2F");
    expect(postAuthRedirect(input({ nextCookie: "/en/practice/", isEnglish: true, path: "/", query: "login=verified" }))).toBe("/en/welcome/?next=%2Fen%2Fpractice%2F");
  });

  it("Given a first sign-in that came from a gift or voucher link, Then the code survives the onboarding flow", () => {
    const next = postAuthRedirect(input({ nextCookie: "/me/pro/?gift=THREADS20&voucher=RAMAT", query: "welcome=1" }));
    expect(next).toBe("/welcome/?next=%2Fme%2Fpro%2F%3Fgift%3DTHREADS20%26voucher%3DRAMAT");
    expect(new URL(next!, "https://x.invalid").searchParams.get("next")).toBe("/me/pro/?gift=THREADS20&voucher=RAMAT");
  });

  it("Given a first sign-in from home with no remembered page, Then the welcome step (Google ?welcome=1, password ?login=verified)", () => {
    expect(postAuthRedirect(input({ query: "welcome=1" }))).toBe("/welcome/");
    expect(postAuthRedirect(input({ query: "login=verified" }))).toBe("/welcome/");
    expect(postAuthRedirect(input({ query: "welcome=1", isEnglish: true }))).toBe("/en/welcome/");
  });

  it("Given a returning user on home (no flag, no cookie), Then stay on home", () => {
    expect(postAuthRedirect(input())).toBeNull();
    expect(postAuthRedirect(input({ query: "welcome=0" }))).toBeNull();
  });

  it("Given no session, another page, or an unsafe cookie, Then no redirect from it", () => {
    expect(postAuthRedirect(input({ hasSession: false, query: "welcome=1", nextCookie: "/practice/" }))).toBeNull();
    expect(postAuthRedirect(input({ path: "/posts/", nextCookie: "/practice/" }))).toBeNull();
    expect(postAuthRedirect(input({ nextCookie: "//evil.example/" }))).toBeNull();
    expect(postAuthRedirect(input({ nextCookie: "https://evil.example/", query: "welcome=1" }))).toBe("/welcome/");
  });

  it("isFirstSignIn reads only the two flags", () => {
    expect(isFirstSignIn(new URLSearchParams("login=verified"))).toBe(true);
    expect(isFirstSignIn(new URLSearchParams("login=failed"))).toBe(false);
  });
});

describe("header sign-up / sign-in links carry the current page", () => {
  it("Given a content page, Then ?next= is that page", () => {
    expect(withNextHref("/signup/", "/practice/sql/wallet-count-per-user/")).toBe("/signup/?next=%2Fpractice%2Fsql%2Fwallet-count-per-user%2F");
    expect(withNextHref("/en/login/", "/en/architecture/kafka-consumer-group/")).toBe("/en/login/?next=%2Fen%2Farchitecture%2Fkafka-consumer-group%2F");
  });

  it("Given home, an auth screen or the welcome step, Then the link stays plain", () => {
    expect(withNextHref("/signup/", "/")).toBe("/signup/");
    expect(withNextHref("/signup/", "/en/")).toBe("/signup/");
    expect(withNextHref("/signup/", "/login/")).toBe("/signup/");
    expect(withNextHref("/signup/", "/welcome/")).toBe("/signup/");
    expect(withNextHref("/signup/", null)).toBe("/signup/");
  });
});

describe("password sign-in target (the email link verifies but no longer signs in)", () => {
  const base = { next: null, nextCookie: null, isVerified: false, isEnglish: false };

  it("Given ?next= or a remembered page, Then back to that page, ?next= first", () => {
    expect(loginTarget({ ...base, next: "/practice/sql/", nextCookie: "/roadmap/" })).toBe("/practice/sql/");
  });

  it("Given a just-verified email with a page to return to, Then the onboarding flow with that page (and its query) as ?next=", () => {
    expect(loginTarget({ ...base, nextCookie: "/roadmap/", isVerified: true })).toBe("/welcome/?next=%2Froadmap%2F");
    expect(loginTarget({ ...base, next: "/me/pro/?voucher=TET20", isVerified: true })).toBe("/welcome/?next=%2Fme%2Fpro%2F%3Fvoucher%3DTET20");
  });

  it("Given a just-verified email and nowhere to return to, Then the welcome step in the page language", () => {
    expect(loginTarget({ ...base, isVerified: true })).toBe("/welcome/");
    expect(loginTarget({ ...base, isVerified: true, isEnglish: true })).toBe("/en/welcome/");
  });

  it("Given a normal sign-in or an unsafe next, Then home", () => {
    expect(loginTarget(base)).toBe("/");
    expect(loginTarget({ ...base, isEnglish: true, next: "/\t/evil.com" })).toBe("/en/");
  });
});

describe("onboarding flow path and the proxy gate", () => {
  const gate = (over: Partial<Parameters<typeof onboardingGate>[0]> = {}) =>
    onboardingGate({ path: "/me/pro/", isEnglish: false, onboarding: true, viewAs: false, isDone: false, isNavigation: true, target: "/me/pro/?gift=THREADS20", ...over });

  it("Given a new account opening a members-only page, Then the flow first, keeping the page with its gift code", () => {
    expect(gate()).toBe("/welcome/?next=%2Fme%2Fpro%2F%3Fgift%3DTHREADS20");
    expect(gate({ isEnglish: true, path: "/interview/review/", target: "/en/interview/review/" })).toBe("/en/welcome/?next=%2Fen%2Finterview%2Freview%2F");
  });

  it("Given an onboarded account, the welcome page itself, the owner viewing as someone, a prefetch or a just-finished flow, Then no redirect", () => {
    expect(gate({ onboarding: false })).toBeNull();
    expect(gate({ onboarding: undefined })).toBeNull();
    expect(gate({ path: "/welcome/" })).toBeNull();
    expect(gate({ path: "/welcome/session/" })).toBeNull();
    expect(gate({ viewAs: true })).toBeNull();
    expect(gate({ isNavigation: false })).toBeNull();
    expect(gate({ isDone: true })).toBeNull();
  });

  it("onboardingPath drops home, the flow itself and unsafe targets", () => {
    expect(onboardingPath(false, "/")).toBe("/welcome/");
    expect(onboardingPath(true, "/en/")).toBe("/en/welcome/");
    expect(onboardingPath(false, "/welcome/?next=%2Fx")).toBe("/welcome/");
    expect(onboardingPath(false, "//evil.example/")).toBe("/welcome/");
    expect(onboardingPath(false, "https://evil.example/")).toBe("/welcome/");
    expect(onboardingPath(false, "/posts/kafka/#outbox")).toBe("/welcome/?next=%2Fposts%2Fkafka%2F%23outbox");
  });
});
