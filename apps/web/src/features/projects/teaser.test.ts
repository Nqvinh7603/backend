import { describe, expect, it } from "vitest";
import { buildGroups, FREE_PER_TECH, matchedKeys, type QuestionMap } from "./questions";
import generated from "./questions.generated.json";
import { buildTeaser, GUEST_VISIBLE } from "./teaser";

const map = generated as unknown as QuestionMap;

describe("buildTeaser (bản thử cho khách)", () => {
  const stack = ["kafka", "spring-boot", "redis"];

  it("Given a stack, When building the teaser, Then exactly 5 questions are readable and the total matches the dossier", () => {
    const teaser = buildTeaser(map, stack, "vi");
    const visible = teaser.groups.flatMap((group) => group.visible);
    expect(visible).toHaveLength(GUEST_VISIBLE);
    expect(teaser.visibleCount).toBe(GUEST_VISIBLE);
    expect(new Set(visible.map((item) => item.key)).size).toBe(GUEST_VISIBLE);
    expect(teaser.total).toBe(matchedKeys(map, stack).size);
    expect(teaser.story).toBe(map.story.length);
  });

  it("Given a stack, Then the readable questions are the first ones a free member sees in the dossier, in the same order", () => {
    const [, ...techs] = buildGroups(map, stack, {}, { isPro: false, locale: "vi" });
    const dossierOrder = techs.flatMap((group) => group.visible.slice(0, FREE_PER_TECH).map((item) => item.key));
    const teaser = buildTeaser(map, stack, "vi");
    expect(teaser.groups.map((group) => group.id)).toEqual(techs.map((group) => group.id));
    expect(teaser.groups.flatMap((group) => group.visible.map((item) => item.key))).toEqual(dossierOrder.slice(0, GUEST_VISIBLE));
    // Spring Boot đứng trước (framework): 3 câu; 2 câu còn lại thuộc công nghệ kế tiếp.
    expect(teaser.groups[0].id).toBe("spring-boot");
    expect(teaser.groups[0].visible).toHaveLength(FREE_PER_TECH);
    expect(teaser.groups[1].visible).toHaveLength(GUEST_VISIBLE - FREE_PER_TECH);
  });

  it("Given the same stack in another order, Then the teaser is identical (deterministic)", () => {
    expect(buildTeaser(map, ["redis", "spring-boot", "kafka"], "en")).toEqual(buildTeaser(map, stack, "en"));
  });

  it("Given each group, Then visible + locked covers every question of that technology", () => {
    for (const group of buildTeaser(map, stack, "vi").groups) {
      expect(group.visible.length + group.locked.length).toBe(group.total);
      expect(group.total).toBe(map.tech[group.id].length);
    }
  });

  it("Given a question shared by two technologies, Then it is readable only once", () => {
    const keys = buildTeaser(map, ["postgresql", "mysql"], "vi").groups.flatMap((group) => group.visible.map((item) => item.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBeLessThanOrEqual(GUEST_VISIBLE);
  });

  it("Given a stack with no question mapping (Lombok only), Then no group, nothing readable, total is the story questions", () => {
    const teaser = buildTeaser(map, ["lombok"], "vi");
    expect(teaser.groups).toEqual([]);
    expect(teaser.visibleCount).toBe(0);
    expect(teaser.total).toBe(map.story.length);
  });
});
