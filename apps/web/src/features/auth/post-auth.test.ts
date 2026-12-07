import { describe, expect, it } from "vitest";
import { isFirstSignIn, loginTarget, postAuthRedirect, withNextHref } from "./post-auth";

const input = (over: Partial<Parameters<typeof postAuthRedirect>[0]> & { query?: string } = {}) => {
  const { query = "", ...rest } = over;
  return { path: "/", isEnglish: false, hasSession: true, nextCookie: null, search: new URLSearchParams(query), ...rest };
};

describe("post-auth redirect", () => {
  it("Given a signed-in user on home with a remembered page, Then back to that page (any sign-in, new or not)", () => {
    expect(postAuthRedirect(input({ nextCookie: "/practice/sql/wallet-count-per-user/" }))).toBe("/practice/sql/wallet-count-per-user/");
    expect(postAuthRedirect(input({ nextCookie: "/architecture/kafka-consumer-group/", query: "welcome=1" }))).toBe("/architecture/kafka-consumer-group/");
    expect(postAuthRedirect(input({ nextCookie: "/en/practice/", isEnglish: true, path: "/", query: "login=verified" }))).toBe("/en/practice/");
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
    expect(loginTarget({ ...base, nextCookie: "/roadmap/", isVerified: true })).toBe("/roadmap/");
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
