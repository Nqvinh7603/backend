import { describe, expect, it } from "vitest";
import { authMode, authModeHref } from "./login-mode";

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
