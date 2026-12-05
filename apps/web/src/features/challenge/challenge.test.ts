import { describe, expect, it } from "vitest";
import { challengePath, challengeShareUrl, challengeSignupHref, challengeView, formatScore, parseGuestResult, rankingHref, shouldClaimGuestResult, untilNext, type ChallengeStatus, type ChallengeToday } from "./challenge";

const today: ChallengeToday = { day: "2026-12-05", kind: "quiz", item: "hashmap", topic: "java-core", titleVi: "HashMap", titleEn: "HashMap", easy: true, tomorrowKind: "quiz", endsAt: "2026-12-05T17:00:00Z" };
const week = { rank: null, score: 0, days: 0, listed: false };
const open: ChallengeStatus = { day: "2026-12-05", done: false, correct: false, firstCorrect: false, streak: 2, week };

describe("đường dẫn thử thách", () => {
  it("Given hai ngôn ngữ, When dựng URL, Then mỗi ngôn ngữ một slug, link chia sẻ có ref và link đăng ký giữ next", () => {
    expect(challengePath("vi")).toBe("/thu-thach/");
    expect(challengePath("en")).toBe("/en/challenge/");
    expect(challengeShareUrl("vi")).toMatch(/\/thu-thach\/\?ref=challenge-share$/);
    expect(challengeSignupHref("en")).toBe("/en/signup/?next=%2Fen%2Fchallenge%2F");
    expect(rankingHref("vi")).toBe("/leaderboard/?metric=challenge");
    expect(rankingHref("en", "last")).toBe("/en/leaderboard/?metric=challenge&period=last");
  });
});

describe("điểm và giờ mở", () => {
  it("Given điểm lẻ nửa, When định dạng, Then dấu thập phân theo ngôn ngữ, số tròn không có phần lẻ", () => {
    expect(formatScore(4, "vi")).toBe("4");
    expect(formatScore(4.5, "vi")).toBe("4,5");
    expect(formatScore(4.5, "en")).toBe("4.5");
  });

  it("Given giờ kết thúc ngày, When tính còn bao lâu, Then giờ + phút làm tròn lên và không âm", () => {
    const end = Date.parse(today.endsAt);
    expect(untilNext(today.endsAt, end - (5 * 60 + 12) * 60_000)).toEqual({ hours: 5, minutes: 12 });
    expect(untilNext(today.endsAt, end - 30_000)).toEqual({ hours: 0, minutes: 1 });
    expect(untilNext(today.endsAt, end + 60_000)).toEqual({ hours: 0, minutes: 0 });
  });
});

describe("kết quả của khách", () => {
  it("Given chuỗi lưu ở máy, When đọc, Then chỉ nhận đúng dạng {day, correct}", () => {
    expect(parseGuestResult('{"day":"2026-12-05","correct":true}')).toEqual({ day: "2026-12-05", correct: true });
    expect(parseGuestResult('{"day":"hôm nay","correct":true}')).toBeNull();
    expect(parseGuestResult('{"day":"2026-12-05"}')).toBeNull();
    expect(parseGuestResult("không phải json")).toBeNull();
    expect(parseGuestResult(null)).toBeNull();
  });

  it("Given khách làm hôm nay rồi đăng ký, When đã có trạng thái thành viên, Then chỉ gửi khi cùng ngày, là trắc nghiệm và chưa làm", () => {
    const saved = { day: "2026-12-05", correct: true };
    expect(shouldClaimGuestResult(saved, today, open)).toBe(true);
    expect(shouldClaimGuestResult({ ...saved, day: "2026-12-04" }, today, open)).toBe(false);
    expect(shouldClaimGuestResult(saved, today, { ...open, done: true })).toBe(false);
    expect(shouldClaimGuestResult(saved, { ...today, kind: "code" }, open)).toBe(false);
    expect(shouldClaimGuestResult(saved, today, null)).toBe(false);
  });
});

describe("trạng thái thẻ", () => {
  it("Given dữ liệu đang tải / rỗng / đã làm, When tính trạng thái, Then đúng một trong năm trạng thái", () => {
    expect(challengeView({ today: undefined, status: undefined, isMember: false, guest: null })).toBe("loading");
    expect(challengeView({ today, status: undefined, isMember: true, guest: null })).toBe("loading");
    expect(challengeView({ today: null, status: null, isMember: true, guest: null })).toBe("none");
    expect(challengeView({ today, status: open, isMember: true, guest: null })).toBe("open");
    expect(challengeView({ today, status: { ...open, done: true }, isMember: true, guest: null })).toBe("done");
    expect(challengeView({ today, status: null, isMember: false, guest: { day: today.day, correct: false } })).toBe("guestDone");
    expect(challengeView({ today, status: null, isMember: false, guest: { day: "2026-12-04", correct: true } })).toBe("open");
  });
});
