import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { archFlows } from "@shared/data/architecture";
import { flowsForPosts, orderedFlows } from "./layout";

const POSTS = join(__dirname, "../../../../../src/content/posts");

describe("architecture flows", () => {
  it("every flow is in the learning order and fits the 4 x 3 grid", () => {
    expect(orderedFlows).toHaveLength(archFlows.length);
    for (const flow of archFlows) {
      const ids = new Set(flow.nodes.map((node) => node.id));
      expect(ids.size, flow.id).toBe(flow.nodes.length);
      for (const node of flow.nodes) expect(node.col <= 3 && node.row <= 2, `${flow.id}/${node.id}`).toBe(true);
      for (const step of flow.steps) expect(ids.has(step.from) && ids.has(step.to), `${flow.id}: ${step.from}>${step.to}`).toBe(true);
    }
  });

  it("links point at real posts in both languages", () => {
    for (const flow of archFlows)
      for (const slug of [flow.post, ...(flow.also ?? [])])
        for (const locale of ["vi", "en"]) expect(existsSync(join(POSTS, locale, `${slug}.md`)), `${flow.id} -> ${locale}/${slug}`).toBe(true);
  });

  it("finds the Kafka and RabbitMQ simulations from their posts", () => {
    expect(flowsForPosts(["message-broker-va-cach-chon"]).map((flow) => flow.id)).toEqual(["rabbitmq-routing", "kafka-consumer-group"]);
    expect(flowsForPosts(["kafka-vi-sao-nhanh-va-ben"], 5).map((flow) => flow.id)).toEqual(["kafka-consumer-group", "kafka-replication"]);
    expect(flowsForPosts(["no-such-post"])).toEqual([]);
  });
});
