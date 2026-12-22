import { describe, expect, it } from "vitest";
import { authMode, authModeHref, giftInNext } from "./login-mode";

describe("authMode", () => {
  it("Given a guest sent from a locked page (?next=), Then sign-up is the default", () => {
    expect(authMode({ next: "/roadmap/" })).toBe("signup");
  });

  it("Given /login with no next, Then it stays a sign-in screen", () => {
    expect(authMode({})).toBe("login");
  });

  it("Given an explicit ?mode=, Then it wins over next", () => {
    expect(authMode({ next: "/roadmap/", mode: "login" })).toBe("login");
    expect(authMode({ mode: "signup" })).toBe("signup");
  });

  it("Given an unsafe next or unknown mode, Then it falls back to sign-in", () => {
    expect(authMode({ next: "//evil.com" })).toBe("login");
    expect(authMode({ next: "https://evil.com" })).toBe("login");
    expect(authMode({ mode: "admin" })).toBe("login");
  });

  it("Given repeated params, Then the first one is used", () => {
    expect(authMode({ next: ["/book/", "/x/"] })).toBe("signup");
  });
});

describe("authModeHref", () => {
  it("Keeps a safe next and sets the mode", () => {
    expect(authModeHref("/login/", "login", "/roadmap/")).toBe("/login/?next=%2Froadmap%2F&mode=login");
  });

  it("Drops an unsafe next", () => {
    expect(authModeHref("/en/login/", "signup", "//evil.com")).toBe("/en/login/?mode=signup");
  });
});

describe("giftInNext", () => {
  it("Given a gift link from a post, Then the clean code is read from next", () => {
    expect(giftInNext("/me/pro/?gift=TESTGIUM&ref=threads")).toBe("TESTGIUM");
    expect(giftInNext("/en/me/pro/?gift=testgium")).toBe("TESTGIUM");
  });

  it("Given no gift, another page or a broken code, Then there is no gift", () => {
    expect(giftInNext(undefined)).toBeNull();
    expect(giftInNext("/me/pro/?voucher=NOEL69K")).toBeNull();
    expect(giftInNext("/roadmap/?gift=TESTGIUM")).toBeNull();
    expect(giftInNext("/me/pro/?gift=a")).toBeNull();
  });

  it("Given an unsafe next, Then there is no gift", () => {
    expect(giftInNext("//evil.com/me/pro/?gift=TESTGIUM")).toBeNull();
  });
});
