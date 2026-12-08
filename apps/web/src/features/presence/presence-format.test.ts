import { describe, expect, it } from "vitest";
import { isOnline, presenceLabel, seenAgo, studyingNowLabel } from "./presence-format";

const NOW = Date.parse("2026-12-08T10:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;

describe("isOnline", () => {
  it("given a heartbeat within 2 minutes, then online; at 2 minutes or older, offline", () => {
    expect(isOnline(ago(0), NOW)).toBe(true);
    expect(isOnline(ago(119_000), NOW)).toBe(true);
    expect(isOnline(ago(2 * MIN), NOW)).toBe(false);
    expect(isOnline(ago(10 * MIN), NOW)).toBe(false);
  });

  it("given no heartbeat or a broken date, then offline", () => {
    expect(isOnline(null, NOW)).toBe(false);
    expect(isOnline(undefined, NOW)).toBe(false);
    expect(isOnline("not-a-date", NOW)).toBe(false);
  });
});

describe("seenAgo", () => {
  it("given a recent heartbeat, then minutes, hours or days ago in vi and en", () => {
    expect(seenAgo("vi", ago(20_000), NOW)).toBe("Vừa xong");
    expect(seenAgo("vi", ago(5 * MIN), NOW)).toBe("5 phút trước");
    expect(seenAgo("vi", ago(2 * 60 * MIN + 59 * MIN), NOW)).toBe("2 giờ trước");
    expect(seenAgo("vi", ago(3 * 24 * 60 * MIN), NOW)).toBe("3 ngày trước");
    expect(seenAgo("en", ago(20_000), NOW)).toBe("Just now");
    expect(seenAgo("en", ago(MIN), NOW)).toBe("1 minute ago");
    expect(seenAgo("en", ago(5 * MIN), NOW)).toBe("5 minutes ago");
    expect(seenAgo("en", ago(60 * MIN), NOW)).toBe("1 hour ago");
    expect(seenAgo("en", ago(2 * 60 * MIN), NOW)).toBe("2 hours ago");
    expect(seenAgo("en", ago(24 * 60 * MIN), NOW)).toBe("1 day ago");
  });

  it("given no heartbeat, a broken date or one older than 7 days, then null (the table prints the day)", () => {
    expect(seenAgo("vi", null, NOW)).toBeNull();
    expect(seenAgo("vi", "nope", NOW)).toBeNull();
    expect(seenAgo("en", ago(8 * 24 * 60 * MIN), NOW)).toBeNull();
  });

  it("given a heartbeat slightly in the future (clock skew), then just now", () => {
    expect(seenAgo("vi", new Date(NOW + 30_000).toISOString(), NOW)).toBe("Vừa xong");
  });
});

describe("presenceLabel", () => {
  it("given the API's online flag, then it wins over the client clock", () => {
    expect(presenceLabel("vi", { online: true, presenceAt: ago(10 * MIN) }, NOW)).toBe("Đang online");
    expect(presenceLabel("en", { online: false, presenceAt: ago(30_000) }, NOW)).toBe("Just now");
  });

  it("given no flag (older API), then online is computed from presenceAt", () => {
    expect(presenceLabel("en", { presenceAt: ago(30_000) }, NOW)).toBe("Online now");
    expect(presenceLabel("vi", { presenceAt: ago(5 * MIN) }, NOW)).toBe("5 phút trước");
    expect(presenceLabel("vi", {}, NOW)).toBeNull();
  });
});

describe("studyingNowLabel", () => {
  it("given fewer than 3 people or a bad count, then hidden", () => {
    for (const count of [0, 1, 2, null, undefined, Number.NaN]) expect(studyingNowLabel("vi", count)).toBeNull();
  });

  it("given 3 or more, then the anonymous count in vi and en", () => {
    expect(studyingNowLabel("vi", 3)).toBe("3 người đang ôn");
    expect(studyingNowLabel("en", 1200)).toBe("1,200 people studying now");
  });
});
