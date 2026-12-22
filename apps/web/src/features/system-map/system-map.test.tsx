import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { INTERVIEW_GROUPS } from "@/features/interview/groups";
import { QUESTION_SCENES, SCENES, type SceneId } from "./scenes";
import { SystemMap } from "./system-map";
import { PARTS, partsOfTopics, TALL, TOPIC_PARTS, WIDE } from "./topology";

const ids = Object.keys(SCENES) as SceneId[];

describe("system map", () => {
  it("given every interview topic, when looking it up, then it has a place on the map", () => {
    const topics = INTERVIEW_GROUPS.flatMap((group) => group.topics);
    expect(topics.filter((topic) => !(topic in TOPIC_PARTS))).toEqual([]);
  });

  it("given topics in any order, when collecting their parts, then each part appears once in map order", () => {
    expect(partsOfTopics(["messaging-kafka", "caching-redis", "caching-redis"])).toEqual(["redis", "kafka", "worker"]);
    expect(partsOfTopics(["behavioral", "unknown-topic"])).toEqual([]);
  });

  it("given both layouts, when placing the boxes, then none leaves the frame", () => {
    for (const layout of [WIDE, TALL]) {
      for (const part of PARTS) {
        const box = layout.boxes[part];
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.w).toBeLessThanOrEqual(100);
        expect(box.y - layout.nodeHeight / 2).toBeGreaterThanOrEqual(0);
        expect(box.y + layout.nodeHeight / 2).toBeLessThanOrEqual(layout.height);
      }
    }
  });

  it("given a part that is down, when drawing the scene, then no packet travels to it", () => {
    const wires = { redis: "redis", db: "db", kafka: "kafka", worker: "work", api1: "lb1", api2: "lb2", lb: "in" } as const;
    for (const id of ids) {
      for (const [part, edge] of Object.entries(wires)) {
        const scene = SCENES[id];
        if (scene.parts[part as keyof typeof wires]?.state === "down") expect(scene.flows[edge], `${id}: ${part}`).toBe(0);
      }
    }
  });

  it("given a question with its own scenes, then it has one for each of its three key points", () => {
    for (const scenes of Object.values(QUESTION_SCENES)) expect(scenes).toHaveLength(3);
  });

  it("given a scene, when rendering in either language, then the picture has a text description", () => {
    for (const locale of ["vi", "en"] as const) {
      const html = renderToStaticMarkup(<SystemMap locale={locale} scene="redisDown" />);
      expect(html).toContain(`role="img" aria-label="${SCENES.redisDown.name[locale]}`);
      expect(html).toContain('data-state="down"');
    }
  });
});
