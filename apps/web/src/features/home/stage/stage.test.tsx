import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PARTS } from "@/features/system-map/topology";
import { shapesOf, SKINS } from "./draw";
import { byDepth, hitBox, routesOf, TALL, WIDE } from "./plan";
import { ALL_ALIVE, errorRate, settled, START, step, without } from "./sim";
import { Stage } from "./stage";
import { cueAfter, explain, FIRST_CUE, latencyText, metricOf, SCENE_ALIVE, SCRIPT, sceneOf, TOUCH_SECONDS, type Cue } from "./words";

describe("stage simulation", () => {
  it("given a healthy system, when time passes, then nothing fails and nothing drifts", () => {
    const sim = settled(ALL_ALIVE, 60);
    expect(errorRate(sim, ALL_ALIVE)).toBeLessThan(0.001);
    expect(sim.p95).toBeCloseTo(START.p95, 0);
    expect(sim.backlog).toBe(0);
  });

  it("given Redis dies, when time passes, then PostgreSQL fills up first and requests fail only after that", () => {
    const alive = without("redis");
    let sim = START;
    let firstError = 0;
    let full = 0;
    for (let time = 0; time < 8; time += 0.05) {
      sim = step(sim, alive, 0.05);
      if (!full && sim.pool >= 0.96) full = time;
      if (!firstError && sim.readErrors > 50) firstError = time;
    }
    expect(full).toBeGreaterThan(1);
    expect(firstError).toBeGreaterThanOrEqual(full);
    expect(Math.round(sim.dbReads)).toBe(10_000);
    expect(sim.p95).toBeGreaterThan(2_000);
  });

  it("given one API box dies, when traffic moves, then the other takes all of it and no request fails", () => {
    const sim = settled(without("api1"));
    expect(Math.round(sim.api2)).toBe(10_000);
    expect(errorRate(sim, without("api1"))).toBeLessThan(0.001);
  });

  it("given the worker stops, when it comes back, then waiting orders drain to zero and none is lost", () => {
    let sim = settled(without("worker"), 6);
    expect(sim.backlog).toBeGreaterThan(10_000);
    expect(errorRate(sim, without("worker"))).toBeLessThan(0.001);
    for (let time = 0; time < 6; time += 0.05) sim = step(sim, ALL_ALIVE, 0.05);
    expect(sim.backlog).toBe(0);
  });

  it("given PostgreSQL dies but Redis lives, when users read, then only the misses fail", () => {
    expect(Math.round(settled(without("db")).readErrors)).toBe(100);
  });

  it("given nothing is answered, when showing the response time, then no number is claimed", () => {
    expect(latencyText(settled(without("lb")), "vi")).toBe("–");
    expect(latencyText(settled(without("redis")), "vi")).toMatch(/^2,\d giây$/);
  });
});

describe("stage drawing and words", () => {
  it("given the canvas cannot read CSS variables, when a block is painted, then its colours are the ones of a notebook cover", () => {
    const css = readFileSync(join(process.cwd(), "src/features/notebook/book-colors.css"), "utf8");
    const hex = (color: readonly number[]) => `#${color.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
    for (const { main, deep, light } of Object.values(SKINS)) expect(css).toContain(`--nb-c: ${hex(main)};\n  --nb-deep: ${hex(deep)};\n  --nb-light: ${hex(light)};`);
  });

  it.each([WIDE, TALL])("given the $id plan, when laying out blocks, then every block stays inside the frame and is big enough to press", (plan) => {
    for (const part of PARTS) {
      const box = hitBox(plan, part);
      expect(box.left, part).toBeGreaterThanOrEqual(0);
      expect(box.top, part).toBeGreaterThanOrEqual(0);
      expect(box.left + box.width, part).toBeLessThanOrEqual(plan.w);
      expect(box.top + box.height, part).toBeLessThanOrEqual(plan.h);
      expect(Math.min(box.width, box.height), part).toBeGreaterThanOrEqual(44);
      expect(shapesOf(plan, part, { rise: 1, level: 0.5 }).length).toBeGreaterThan(2);
      expect(shapesOf(plan, part, { rise: 0, level: 0 })).toHaveLength(1);
    }
    expect(new Set(byDepth(plan)).size).toBe(PARTS.length);
    for (const route of routesOf(plan).values()) expect(route.length).toBeGreaterThan(20);
  });

  it.each(["vi", "en"] as const)("given any single block dies, when explaining in %s, then the caption and its number line change", (locale) => {
    const healthy = explain(ALL_ALIVE, locale);
    for (const part of PARTS) {
      const alive = without(part);
      expect(explain(alive, locale)).not.toBe(healthy);
      expect(metricOf(part, settled(alive), alive, locale)).not.toBe(metricOf(part, START, ALL_ALIVE, locale));
    }
    expect(explain(without("redis", "kafka"), locale, "kafka")).toBe(explain(without("kafka"), locale));
  });

  it("given the autoplay script, when it loops, then every incident is followed by a recovery", () => {
    SCRIPT.forEach(({ scene }, index) => {
      if (scene !== "healthy") expect(SCRIPT[(index + 1) % SCRIPT.length].scene).toBe("healthy");
    });
    expect(sceneOf(without("redis"))).toBe("redisDown");
    expect(sceneOf(without("redis", "db"))).toBeUndefined();
  });

  // Chạy đồng hồ của mô hình cho tới lúc nó tự nghỉ.
  const playUntilRest = (isAuto: boolean, limit = 120) => {
    const scenes = [SCRIPT[0].scene];
    let cue: Cue = FIRST_CUE;
    let sim = START;
    for (let time = 0; time < limit; time += 0.05) {
      sim = step(sim, SCENE_ALIVE[SCRIPT[cue.index].scene], 0.05);
      const next = cueAfter(cue, 0.05, isAuto);
      if (next === "rest") return { scenes, sim, seconds: time };
      if (next.index !== cue.index) scenes.push(SCRIPT[next.index].scene);
      cue = next;
    }
    return { scenes, sim, seconds: Infinity };
  };

  it("given nobody touches it, when every incident has played once, then it rests on a healthy system with nothing left waiting", () => {
    const { scenes, sim, seconds } = playUntilRest(true);
    expect(scenes).toEqual(SCRIPT.map(({ scene }) => scene));
    expect(seconds).toBeLessThan(45);
    expect(scenes.at(-1)).toBe("healthy");
    expect(sim.backlog).toBe(0);
    expect(Math.round(sim.p95)).toBe(Math.round(START.p95));
  });

  it("given someone switched a block off, when nobody touches it for a while, then it rests without playing the script", () => {
    const { scenes, seconds } = playUntilRest(false);
    expect(scenes).toEqual([SCRIPT[0].scene]);
    expect(Math.round(seconds)).toBe(TOUCH_SECONDS);
  });

  it("given no JavaScript, when the page is served, then the still picture, the heading, the note and the question link are in the HTML", () => {
    const html = renderToStaticMarkup(
      <Stage locale="vi" questions={[{ scene: "redisDown", href: "/interview/caching-redis/cache-aside-pattern/", title: "Cache-aside", topic: { id: "caching-redis", title: "Redis" }, level: { id: "junior", label: "Junior" } }]}>
        <h1>Tiêu đề</h1>
      </Stage>,
    );
    expect(html).toContain("<h1>Tiêu đề</h1>");
    expect(html.match(/class="stage-still-blocks"/g)).toHaveLength(2);
    expect(html).toContain("PostgreSQL chỉ nhận 100 lượt mỗi giây");
    expect(html).toContain("Mô phỏng, số liệu minh hoạ");
    expect(html).toContain('href="/interview/caching-redis/cache-aside-pattern');
    expect(html.match(/aria-label="Tắt Redis"/g)).toHaveLength(2);
  });
});
