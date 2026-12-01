import { describe, expect, it } from "vitest";
import { classifyProRoute, isPrefetch } from "./pro-gate";

describe("pro route classification", () => {
  it("given a question page, then question", () => {
    expect(classifyProRoute("/interview/jvm/gc-tuning")).toEqual({ kind: "question", topic: "jvm", slug: "gc-tuning" });
  });

  it("given a per-question answer JSON, then answer", () => {
    expect(classifyProRoute("/interview/answers/jvm/gc-tuning")).toEqual({ kind: "answer", topic: "jvm", slug: "gc-tuning" });
  });

  it("given the locked URL typed directly, then locked", () => {
    expect(classifyProRoute("/interview/jvm/gc-tuning/locked")).toEqual({ kind: "locked", topic: "jvm", slug: "gc-tuning" });
    expect(classifyProRoute("/interview/jvm/gc-tuning/preview")).toEqual({ kind: "preview", topic: "jvm", slug: "gc-tuning" });
  });

  it.each(["/interview/mock", "/interview/mock/locked"])("given %s, then mock", (url) => {
    expect(classifyProRoute(url)).toEqual({ kind: "mock" });
  });

  it.each(["/interview", "/interview/review", "/interview/java-core", "/interview/answers/java-core", "/posts/x/y", "/interview/review/x", "/interview/a/b/c"])("given %s, then not a pro route", (url) => {
    expect(classifyProRoute(url)).toBeNull();
  });
});

describe("prefetch detection", () => {
  const cases: Record<string, string>[] = [{ "next-router-prefetch": "1" }, { "next-router-segment-prefetch": "/_tree" }, { purpose: "prefetch" }, { "sec-purpose": "prefetch;prerender" }];
  it.each(cases)("given %j, then prefetch", (headers) => {
    expect(isPrefetch(new Headers(headers))).toBe(true);
  });

  it("given a navigation, then not prefetch", () => {
    expect(isPrefetch(new Headers({ rsc: "1" }))).toBe(false);
  });
});
