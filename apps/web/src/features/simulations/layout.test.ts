import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { archFlows } from "@shared/data/architecture";
import { flowGroups, flowsForPosts, orderedFlows, THUMB, THUMB_H, THUMB_W, thumbFlow } from "./layout";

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

  it("Given the six interview flows added 05/12/2026, When listing flows, Then each exists once with real steps", () => {
    const ids = archFlows.map((flow) => flow.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ["distributed-lock", "db-connection-pool", "cqrs-read-model", "cdc-debezium", "websocket-fanout", "db-index-lookup"]) {
      const flow = archFlows.find((item) => item.id === id);
      expect(flow, id).toBeDefined();
      expect(flow!.steps.length, id).toBeGreaterThanOrEqual(6);
    }
  });

  it("Given every flow, Then it has a one-line hook and an interview point in both languages", () => {
    for (const flow of archFlows)
      for (const locale of ["vi", "en"] as const) {
        expect(flow.teaches[locale].length, `${flow.id} teaches`).toBeGreaterThan(10);
        expect(flow.teaches[locale].length, `${flow.id} teaches is one line`).toBeLessThanOrEqual(100);
        expect(flow.takeaway[locale].length, `${flow.id} takeaway`).toBeGreaterThan(20);
        for (const step of flow.steps) expect(step.text[locale].trim(), `${flow.id} step`).not.toBe("");
      }
  });

  it("Given the index page, When grouping by topic, Then every flow is in exactly one group, easiest group first", () => {
    const groups = flowGroups();
    expect(groups.flatMap((group) => group.flows).length).toBe(orderedFlows.length);
    expect(new Set(groups.map((group) => group.category)).size).toBe(groups.length);
    expect(groups[0].flows[0].id).toBe(orderedFlows[0].id);
    for (const group of groups) expect(group.flows.every((flow) => flow.category === group.category)).toBe(true);
  });

  it("Given any flow, When drawing its thumbnail, Then every node and arrow stays inside the fixed frame", () => {
    for (const flow of archFlows) {
      const { nodes, edges } = thumbFlow(flow);
      for (const node of nodes) {
        expect(node.x - THUMB.node / 2, flow.id).toBeGreaterThanOrEqual(0);
        expect(node.y - THUMB.node / 2, flow.id).toBeGreaterThanOrEqual(0);
        expect(node.x + THUMB.node / 2, flow.id).toBeLessThanOrEqual(THUMB_W);
        expect(node.y + THUMB.node / 2, flow.id).toBeLessThanOrEqual(THUMB_H);
      }
      for (const edge of edges) for (const value of [edge.x1, edge.y1, edge.x2, edge.y2]) expect(Number.isFinite(value), flow.id).toBe(true);
    }
  });

  it("Given the index page's browser code, Then it never imports the flow data (guests load that chunk)", () => {
    const source = readFileSync(join(__dirname, "index-client.tsx"), "utf8");
    expect(source).not.toMatch(/^import .*from "(\.\/layout|\.\/flow-card|\.\/hero|@shared\/data\/architecture|@\/features\/simulations\/layout)"/m);
  });
});
