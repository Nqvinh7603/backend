import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("security headers on every route", () => {
  it("Given any page, When served, Then anti-framing, nosniff, referrer and permissions headers are set", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const all = rules.find((rule) => rule.source === "/:path*");
    const headers = Object.fromEntries((all?.headers ?? []).map(({ key, value }) => [key, value]));

    expect(headers).toEqual({
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });

  it("Given the edge cache, Then no rule adds Vary or Set-Cookie (cache keys stay as they are)", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const keys = rules.flatMap((rule) => rule.headers.map(({ key }) => key.toLowerCase()));
    expect(keys).not.toContain("vary");
    expect(keys).not.toContain("set-cookie");
  });

  it("Given any response, Then X-Powered-By is not sent", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
