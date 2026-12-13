import { describe, expect, it } from "vitest";
import { isFreeLevelCard, isShareId, shareCtaPath, shareDeletedCtaPath, shareHeadline, shareIdOf, shareLevelTestPath, shareLinkPath, type ResultShare } from "./result-card";

const ID = "abcd1234efgh5678";
const ai: ResultShare = { id: ID, kind: "ai_grade", lang: "vi", displayName: null, createdAt: "2026-12-13T00:00:00Z", aiGrade: { slug: "acid", topic: "transactions", title: "ACID là gì?", score: 8, passed: true, strengths: ["WAL"] }, levelTest: null };
const level: ResultShare = { ...ai, kind: "level_test", displayName: "Duy N.", aiGrade: null, levelTest: { level: "middle", score: 62, verified: true, areas: [], weakArea: null } };

describe("result card links", () => {
  it("given a card page path, when parsed, then only /s/<16 chars>/ in either locale yields an id", () => {
    expect(shareIdOf(`/s/${ID}/`)).toBe(ID);
    expect(shareIdOf(`/en/s/${ID}/`)).toBe(ID);
    expect(shareIdOf(`/s/${ID}/x/`)).toBeNull();
    expect(shareIdOf("/s/short/")).toBeNull();
    expect(isShareId(ID.toUpperCase())).toBe(false);
  });

  it("given a card, when linked, then the shared link and the CTA carry ref=share", () => {
    expect(shareLinkPath("vi", ID)).toBe(`/s/${ID}/?ref=share`);
    expect(shareLinkPath("en", ID)).toBe(`/en/s/${ID}/?ref=share`);
    expect(shareCtaPath("vi", ai)).toBe("/interview/transactions/acid/?ref=share");
    expect(shareCtaPath("en", level)).toBe("/en/level-test/?ref=share");
  });

  it("given no opted-in name, when titled, then the card is anonymous", () => {
    expect(shareHeadline("vi", ai)).toBe("Một bạn dev được AI chấm 8/10");
    expect(shareHeadline("vi", level)).toBe("Duy N. đạt Middle");
  });

  it("given a deleted card or a free level card, when the page invites the viewer, then the links carry ref=share", () => {
    expect(shareDeletedCtaPath("vi")).toBe("/interview/ai/?ref=share");
    expect(shareLevelTestPath("vi")).toBe("/level-test/?ref=share");
    expect(shareLevelTestPath("en")).toBe("/en/level-test/?ref=share");
  });

  it("given a level card, when it only has the weakest area, then it is the free card (Pro shows every area)", () => {
    const weak = { area: "java", correct: 1, total: 4, percent: 25 };
    expect(isFreeLevelCard({ ...level, levelTest: { ...level.levelTest!, weakArea: weak } })).toBe(true);
    expect(isFreeLevelCard({ ...level, levelTest: { ...level.levelTest!, areas: [weak], weakArea: weak } })).toBe(false);
    expect(isFreeLevelCard(ai)).toBe(false);
  });
});
