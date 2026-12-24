import { describe, expect, it } from "vitest";
import { OPEN_ADS, openAdsWanted } from "./open-ads";
import questions from "./questions.generated.json";
import { buildSchedule, type JdQuestionMap } from "./schedule";
import { SKILLS } from "./skills";

describe("open-ads.ts", () => {
  const { skills, total } = OPEN_ADS;

  it("ranks known skills by how many ads name them", () => {
    const known = new Set(SKILLS.map((skill) => skill.id));
    expect(skills.filter((skill) => !known.has(skill.id))).toEqual([]);
    expect(new Set(skills.map((skill) => skill.id)).size).toBe(skills.length);
    const counts = skills.map((skill) => skill.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(Math.max(...counts)).toBeLessThanOrEqual(total);
  });

  it("never counts a product in more ads than its own skill", () => {
    for (const { count, brands = [] } of skills) for (const [, own] of brands) expect(own).toBeLessThanOrEqual(count);
  });

  it("Given the ads, Then Java and what half of them ask for is required, the rare ones are left out", () => {
    const wanted = openAdsWanted({ total: 16, skills: skills.filter((skill) => ["sql", "security", "git", "microservices", "jpa", "dsa"].includes(skill.id)) });
    expect(wanted).toEqual([
      { id: "java", strength: "must" },
      { id: "sql", strength: "must", product: "oracle" },
      { id: "security", strength: "must" },
      { id: "git", strength: "plus" },
      { id: "microservices", strength: "plus" },
    ]);
  });

  it("fills a week with questions, every wanted skill included", () => {
    const wanted = openAdsWanted();
    const schedule = buildSchedule(questions as unknown as JdQuestionMap, wanted, { level: "middle", days: 7, today: "2026-12-24", locale: "vi" });
    expect(schedule.days.filter((day) => day.questions.length === 0)).toEqual([]);
    const covered = new Set(schedule.questions.map((question) => question.skill));
    expect(wanted.filter((skill) => !covered.has(skill.id))).toEqual([]);
  });
});
