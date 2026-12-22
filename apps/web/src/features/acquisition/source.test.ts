import { describe, expect, it } from "vitest";
import { cleanRef, isHumanNavigation, referralCode, refFromUrl, resolveSource, returnSource } from "./source";

const SELF = ["steelreed.com", "www.steelreed.com"];

describe("resolveSource", () => {
  it("Given ?ref, Then it wins over the referer and is cleaned", () => {
    expect(resolveSource("threads", "https://www.google.com/", SELF)).toBe("threads");
    expect(resolveSource(" FB ", null, SELF)).toBe("fb");
    expect(resolveSource("<script>", null, SELF)).toBe("script-");
    expect(resolveSource("", "https://unikorn.vn/p/steelreed", SELF)).toBe("unikorn");
  });

  it("Given a known referer, Then it maps to a short name", () => {
    expect(resolveSource(null, "https://www.google.com.vn/", SELF)).toBe("google");
    expect(resolveSource(null, "https://l.facebook.com/l.php?u=x", SELF)).toBe("fb");
    expect(resolveSource(null, "https://www.threads.com/@x", SELF)).toBe("threads");
    expect(resolveSource(null, "https://marketplace.visualstudio.com/items?itemName=steelreed.steelreed", SELF)).toBe("vscode");
    expect(resolveSource(null, "https://chatgpt.com/", SELF)).toBe("chatgpt");
  });

  it("Given an unknown site, Then its host; Given no referer, Then direct; Given this site, Then null", () => {
    expect(resolveSource(null, "https://blog.example.dev/post", SELF)).toBe("blog.example.dev");
    expect(resolveSource(null, null, SELF)).toBe("direct");
    expect(resolveSource(null, "not a url", SELF)).toBe("direct");
    expect(resolveSource(null, "https://steelreed.com/interview/", SELF)).toBeNull();
    expect(resolveSource(null, "https://www.steelreed.com/", SELF)).toBeNull();
  });

  it("cleanRef keeps the API format", () => {
    expect(cleanRef("a".repeat(60))).toHaveLength(40);
    expect(cleanRef("---")).toBeNull();
    expect(cleanRef(null)).toBeNull();
  });
});

describe("isHumanNavigation", () => {
  const nav = (extra: Record<string, string>) => new Headers({ "user-agent": "Mozilla/5.0 (Macintosh) Chrome/131", "sec-fetch-dest": "document", ...extra });
  it("counts a browser page load only", () => {
    expect(isHumanNavigation(nav({}))).toBe(true);
    expect(isHumanNavigation(nav({ "sec-fetch-dest": "empty" }))).toBe(false);
    expect(isHumanNavigation(nav({ "sec-purpose": "prefetch" }))).toBe(false);
    expect(isHumanNavigation(nav({ rsc: "1" }))).toBe(false);
    expect(isHumanNavigation(nav({ "user-agent": "facebookexternalhit/1.1" }))).toBe(false);
    expect(isHumanNavigation(nav({ "user-agent": "Googlebot/2.1" }))).toBe(false);
    expect(isHumanNavigation(new Headers({ "user-agent": "Mozilla/5.0", accept: "text/html,*/*" }))).toBe(true);
  });
});

describe("referral links", () => {
  it("Given ?ref=r-<code>, Then the code is kept and the source is referral", () => {
    expect(referralCode("r-abcd2345")).toBe("abcd2345");
    expect(referralCode(" R-ABCD2345 ")).toBe("abcd2345");
    expect(resolveSource("r-abcd2345", "https://www.threads.com/@x", SELF)).toBe("referral");
  });

  it("Given anything else, Then no code and the ref stays a normal source", () => {
    expect(referralCode("threads")).toBeNull();
    expect(referralCode("r-abc")).toBeNull();
    expect(referralCode("r-abcd1234")).toBeNull();
    expect(referralCode("r-abcd23456")).toBeNull();
    expect(referralCode(null)).toBeNull();
    expect(resolveSource("r-abc", null, SELF)).toBe("r-abc");
  });
});

describe("member email links", () => {
  it("Given ?ref=email-<kind>, Then it is a return source counted even for signed-in members", () => {
    expect(returnSource("email-reengage")).toBe("email-reengage");
    expect(returnSource(" Email-Reengage ")).toBe("email-reengage");
    expect(resolveSource("email-reengage", null, SELF)).toBe("email-reengage");
  });

  it("Given any other ref, Then it is not a return source", () => {
    expect(returnSource("threads")).toBeNull();
    expect(returnSource("email-")).toBeNull();
    expect(returnSource("r-abcd2345")).toBeNull();
    expect(returnSource(null)).toBeNull();
  });
});

describe("refFromUrl", () => {
  const ref = (query: string) => refFromUrl(new URLSearchParams(query));
  it("Given trang đăng nhập có ref trong next, When không có ref ngoài, Then lấy ref trong next", () => {
    expect(ref("next=%2Fme%2Fpro%2F%3Fgift%3DTESTGIUM%26ref%3Dthreads")).toBe("threads");
  });
  it("Given có ref ngoài, Then ref ngoài thắng", () => {
    expect(ref("ref=discord&next=%2F%3Fref%3Dthreads")).toBe("discord");
  });
  it("Given next không có ref hoặc là địa chỉ ngoài site, Then không có nguồn", () => {
    expect(ref("next=%2Fme%2F")).toBeNull();
    expect(ref("next=https%3A%2F%2Fx.com%2F%3Fref%3Dthreads")).toBeNull();
    expect(ref("")).toBeNull();
  });
});
