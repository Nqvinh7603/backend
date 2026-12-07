import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { buildProjectQuestions, OUTPUT_FILE } from "../../../scripts/build-project-questions.mjs";
import { answerCounts, buildGroups, FREE_PER_TECH, matchedKeys, notYetKeys, type QuestionMap } from "./questions";
import generated from "./questions.generated.json";
import { STORY_QUESTION_KEYS } from "./story-questions";
import { TECHS } from "./techs";

const map = generated as unknown as QuestionMap;

describe("questions.generated.json", () => {
  it("is up to date (run node scripts/build-project-questions.mjs)", () => {
    expect(JSON.parse(fs.readFileSync(OUTPUT_FILE, "utf8"))).toEqual(buildProjectQuestions());
  });

  it("maps the five story questions and has at least 3 questions for RabbitMQ, Flyway and Testcontainers", () => {
    expect(map.story).toHaveLength(5);
    for (const key of map.story) expect(map.q[key]).toBeDefined();
    for (const id of ["rabbitmq", "flyway", "testcontainers", "kafka", "spring-boot", "redis", "postgresql"]) expect(map.tech[id]?.length ?? 0).toBeGreaterThanOrEqual(3);
  });

  it("story-questions.ts copies the five story titles in the same order", () => {
    expect(STORY_QUESTION_KEYS.map((item) => item.key)).toEqual(map.story);
    for (const item of STORY_QUESTION_KEYS) expect([item.vi, item.en]).toEqual(map.q[item.key].slice(0, 2));
  });

  it("only lists technologies of the catalog, easy questions first", () => {
    const ids = new Set(TECHS.map((tech) => tech.id));
    for (const [id, keys] of Object.entries(map.tech)) {
      expect(ids.has(id)).toBe(true);
      const ranks = keys.map((key) => "jms".indexOf(map.q[key][2]));
      expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    }
  });
});

describe("buildGroups", () => {
  const stack = ["kafka", "spring-boot", "lombok"];

  it("Given a free member, Then the story group comes first and is whole, each technology shows 3 and locks the rest", () => {
    const groups = buildGroups(map, stack, {}, { isPro: false, locale: "vi" });
    expect(groups.map((group) => group.id)).toEqual(["story", "spring-boot", "kafka"]);
    expect(groups[0].visible).toHaveLength(5);
    expect(groups[0].locked).toBe(0);
    const kafka = groups[2];
    expect(kafka.visible).toHaveLength(FREE_PER_TECH);
    expect(kafka.locked).toBe(map.tech.kafka.length - FREE_PER_TECH);
    expect(kafka.visible[0].title).toBe(map.q[map.tech.kafka[0]][0]);
  });

  it("Given a Pro member, Then nothing is locked and titles follow the locale", () => {
    const groups = buildGroups(map, stack, {}, { isPro: true, locale: "en" });
    expect(groups.every((group) => group.locked === 0)).toBe(true);
    expect(groups[2].visible[0].title).toBe(map.q[map.tech.kafka[0]][1]);
  });

  it("Given answers, Then per-group ok counts and totals ignore answers outside the stack", () => {
    const [first, second] = map.tech.kafka;
    const answers = { [first]: "ok", [second]: "no", "spring-boot/not-in-stack-anymore": "ok", [map.story[0]]: "ok" } as const;
    const groups = buildGroups(map, stack, answers, { isPro: false, locale: "vi" });
    expect(groups.find((group) => group.id === "kafka")?.ok).toBe(1);
    const counts = answerCounts(map, stack, answers);
    expect(counts).toEqual({ total: matchedKeys(map, stack).size, ok: 2, no: 1, unmarked: matchedKeys(map, stack).size - 3 });
    expect(notYetKeys(groups, answers)).toEqual([second]);
  });

  it("Given a question shared by two technologies, Then it counts once in the total", () => {
    const shared = map.tech.kafka.filter((key) => map.tech["spring-cloud"]?.includes(key));
    const both = matchedKeys(map, ["kafka", "spring-cloud"]).size;
    expect(both).toBe(5 + map.tech.kafka.length + map.tech["spring-cloud"].length - shared.length - map.story.filter(() => false).length);
  });
});
