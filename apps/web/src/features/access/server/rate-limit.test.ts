import { describe, expect, it } from "vitest";
import { clientIp, createSlidingWindow } from "./rate-limit";

describe("guest page-view limit (sliding window)", () => {
  it("given 120 views in 10 minutes, when the 121st arrives, then it is refused with Retry-After", () => {
    let t = 0;
    const limiter = createSlidingWindow({ limit: 120, windowMs: 600_000, now: () => t });
    for (let i = 0; i < 120; i++) {
      t = i * 1000;
      expect(limiter.hit("1.1.1.1").allowed).toBe(true);
    }
    const refused = limiter.hit("1.1.1.1");
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBe(Math.ceil((0 + 600_000 - t) / 1000));
  });

  it("given the oldest view leaves the window, then one more view is allowed", () => {
    let t = 0;
    const limiter = createSlidingWindow({ limit: 2, windowMs: 1000, now: () => t });
    limiter.hit("ip");
    t = 500;
    limiter.hit("ip");
    expect(limiter.hit("ip").allowed).toBe(false);
    t = 1001;
    expect(limiter.hit("ip").allowed).toBe(true);
  });

  it("given client-side fetches weigh 0.2, then five of them cost one view", () => {
    const limiter = createSlidingWindow({ limit: 1, now: () => 0 });
    for (let i = 0; i < 5; i++) expect(limiter.hit("ip", 0.2).allowed).toBe(true);
    expect(limiter.hit("ip", 0.2).allowed).toBe(false);
  });

  it("given different IPs, then each has its own budget", () => {
    const limiter = createSlidingWindow({ limit: 1, now: () => 0 });
    expect(limiter.hit("a").allowed).toBe(true);
    expect(limiter.hit("b").allowed).toBe(true);
    expect(limiter.hit("a").allowed).toBe(false);
  });

  it("given more IPs than maxKeys, then memory stays bounded", () => {
    const limiter = createSlidingWindow({ limit: 1, maxKeys: 3, now: () => 0 });
    for (const ip of ["a", "b", "c", "d", "e"]) limiter.hit(ip);
    expect(limiter.size()).toBe(3);
  });
});

describe("clientIp", () => {
  it("prefers Cloudflare's header, then the first X-Forwarded-For hop", () => {
    expect(clientIp(new Headers({ "cf-connecting-ip": "9.9.9.9", "x-forwarded-for": "1.1.1.1" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 10.0.0.1" }))).toBe("1.1.1.1");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
