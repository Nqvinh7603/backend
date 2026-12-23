"use client";

import { ArrowRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { QuestionLevel } from "@/features/interview/deck";
import { QuestionPlace } from "@/features/interview/question-sheet";
import { SCENES } from "@/features/system-map/scenes";
import { PART_NAMES, PARTS, type PartId } from "@/features/system-map/topology";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { HeroSceneId } from "../hero";
import { todayStrings } from "../strings";
import { createEngine, type Engine } from "./engine";
import { hitBox, TALL, WIDE, type Plan } from "./plan";
import { ALL_ALIVE, errorRate, settled, START, type Alive } from "./sim";
import { StillScene } from "./still";
import { backlogText, cueAfter, explain, FIRST_CUE, latencyText, metricOf, PART_SCENE, percentText, SCENE_ALIVE, sceneOf, SCRIPT } from "./words";
import "./stage.css";

export type HeroQuestion = { scene: HeroSceneId; href: string; title: string; topic: { id: string; title: string }; level: { id: QuestionLevel; label: string } };

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (listener: () => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

// Sân khấu của trang chủ khách (23/12/2026): bản đồ hệ thống tự chạy, tự hỏng, và ai cũng tắt bật được từng khối. HTML từ server là
// bản đứng yên đầy đủ (SVG, chữ, link); canvas chỉ thay phần hình khi chuyển động được phép. Tự chạy dừng ngay khi người xem chạm vào,
// và mô hình không bao giờ chạy mãi (words.ts, cueAfter): "rest" là tự nghỉ, "pause" là người xem bấm dừng.
type Halt = "none" | "rest" | "pause";

export function Stage({ locale, questions, children }: { locale: Locale; questions: readonly HeroQuestion[]; children: ReactNode }) {
  const text = todayStrings(locale).stage;
  const root = useRef<HTMLElement>(null);
  const engine = useRef<Engine | null>(null);
  const cue = useRef(FIRST_CUE);
  const isAuto = useRef(true);
  const halted = useRef<Halt>("none");
  const sync = useRef(() => {});
  const aliveNow = useRef<Alive>(ALL_ALIVE);
  const [alive, setAlive] = useState<Alive>(ALL_ALIVE);
  const [active, setActive] = useState<HeroSceneId | undefined>(questions[0]?.scene);
  const [last, setLast] = useState<PartId>();
  const [isTouched, setTouched] = useState(false);
  const [halt, setHalt] = useState<Halt>("none");
  const [isLive, setLive] = useState(false);
  const isReduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia(REDUCED).matches, () => false);

  // Bản đứng yên mở đầu bằng cảnh Redis chết; bản chạy bắt đầu lúc còn khoẻ.
  const shown = isReduced && !isTouched ? SCENE_ALIVE.redisDown : alive;
  const sim = useMemo(() => (isReduced ? settled(shown) : START), [isReduced, shown]);
  const scene = sceneOf(shown);

  const apply = useCallback(
    (next: Alive, question?: HeroSceneId) => {
      setAlive(next);
      aliveNow.current = next;
      engine.current?.setAlive(next);
      if (question && questions.some((item) => item.scene === question)) setActive(question);
    },
    [questions],
  );

  const hold = useCallback((next: Halt) => {
    halted.current = next;
    setHalt(next);
    sync.current();
  }, []);

  // Chạy tiếp cảnh đang có, không theo kịch bản nữa.
  const wake = () => {
    isAuto.current = false;
    cue.current = FIRST_CUE;
    hold("none");
  };

  const touch = (next: Alive, question?: HeroSceneId, part?: PartId) => {
    setLast(part);
    setTouched(true);
    wake();
    apply(next, question);
  };

  useEffect(() => {
    const element = root.current;
    if (!element || isReduced) return;
    let isSeen = false;
    let plan: Plan | null = null;
    const run = () => {
      if (isSeen && halted.current === "none" && document.visibilityState === "visible") engine.current?.start();
      else engine.current?.stop();
    };
    sync.current = run;
    const onScriptTime = (seconds: number) => {
      const next = cueAfter(cue.current, seconds, isAuto.current);
      const isNewScene = next !== "rest" && next.index !== cue.current.index;
      cue.current = next === "rest" ? FIRST_CUE : next;
      if (next === "rest") return hold("rest");
      if (!isNewScene) return;
      const { scene: now } = SCRIPT[next.index];
      apply(SCENE_ALIVE[now], now === "healthy" ? undefined : now);
    };
    const build = () => {
      const next = element.clientWidth >= 900 ? WIDE : TALL;
      if (next === plan) return;
      plan = next;
      engine.current?.destroy();
      const canvas = element.querySelector<HTMLCanvasElement>(`[data-plan="${next.id}"] canvas`);
      if (!canvas) return;
      engine.current = createEngine({ root: element, canvas, chart: element.querySelector<HTMLCanvasElement>("[data-chart]"), plan: next, locale, alive: aliveNow.current, onScriptTime });
      setLive(true);
      run();
    };
    const seen = new IntersectionObserver(([entry]) => {
      isSeen = entry.isIntersecting;
      run();
    });
    const sized = new ResizeObserver(build);
    seen.observe(element);
    sized.observe(element);
    document.addEventListener("visibilitychange", run);
    return () => {
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", run);
      sync.current = () => {};
      engine.current?.destroy();
      engine.current = null;
      setLive(false);
    };
  }, [apply, hold, isReduced, locale]);

  const toggle = (part: PartId) => touch({ ...shown, [part]: !shown[part] }, PART_SCENE[part], part);
  const errors = errorRate(sim, shown);
  const caption = explain(shown, locale, last);

  return (
    <section ref={root} className="hub-band stage" data-live-canvas={isLive ? "" : undefined} data-touched={isTouched ? "" : undefined} aria-label={text.label}>
      <div className="stage-inner">
        <div className="stage-head">{children}</div>
        {[WIDE, TALL].map((plan) => (
          <div key={plan.id} className="stage-scene" data-plan={plan.id} style={{ aspectRatio: `${plan.w} / ${plan.h}` }}>
            <StillScene plan={plan} sim={sim} alive={shown} className="stage-still" />
            <canvas className="stage-canvas" aria-hidden="true" />
            {PARTS.map((part) => {
              const box = hitBox(plan, part);
              const name = PART_NAMES[part][locale];
              return (
                <button
                  key={part}
                  type="button"
                  className="stage-node"
                  data-part={part}
                  data-dead={shown[part] ? undefined : ""}
                  aria-label={shown[part] ? text.kill(name) : text.revive(name)}
                  style={{ left: `${(box.left / plan.w) * 100}%`, top: `${(box.top / plan.h) * 100}%`, width: `${(box.width / plan.w) * 100}%`, height: `${(box.height / plan.h) * 100}%` }}
                  onClick={() => toggle(part)}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "mouse") return;
                    if (halted.current === "rest") wake();
                    engine.current?.hover(part);
                  }}
                  onPointerLeave={() => engine.current?.hover(null)}
                >
                  <span className="stage-label" aria-hidden="true">
                    <span className="stage-name">{name}</span>
                    <span className="stage-metric" data-live={part}>
                      {metricOf(part, sim, isReduced ? shown : ALL_ALIVE, locale)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
        <p className="stage-hint">{text.hint}</p>
        <div className="stage-meters" aria-hidden="true">
          <div className="stage-latency">
            <p className="stage-meter-label">{text.latency}</p>
            <p className="stage-big" data-live="p95" data-tone={sim.p95 > 1_000 ? "bad" : ""}>
              {latencyText(sim, locale)}
            </p>
            <canvas data-chart="" className="stage-chart" />
          </div>
          <div className="stage-pair">
            <div>
              <p className="stage-meter-label">{text.errors}</p>
              <p className="stage-mid" data-live="errors" data-tone={errors > 0.005 ? "bad" : ""}>
                {percentText(errors)}
              </p>
            </div>
            <div>
              <p className="stage-meter-label">{text.backlog}</p>
              <p className="stage-mid" data-live="backlog">
                {backlogText(sim, locale)}
              </p>
            </div>
          </div>
        </div>
        {active && (
          <div className="stage-panel">
            <div className="stage-story">
            <div role="group" aria-label={text.pick} className="stage-tabs">
              {questions.map((question) => (
                <button key={question.scene} type="button" aria-pressed={question.scene === scene} className="stage-tab" onClick={() => touch(SCENE_ALIVE[question.scene], question.scene)}>
                  {SCENES[question.scene].name[locale]}
                </button>
              ))}
              {!isReduced && (
                <button
                  type="button"
                  className="stage-pause"
                  aria-label={halt === "none" ? text.pause : text.play}
                  onClick={() => {
                    if (halt === "none") return hold("pause");
                    // Chạy tiếp là quay lại chế độ tự chạy; người xem đã tắt bật khối nào thì chạy lại từ đầu.
                    if (!isAuto.current) apply(ALL_ALIVE);
                    if (!isAuto.current) cue.current = FIRST_CUE;
                    isAuto.current = true;
                    setLast(undefined);
                    setTouched(false);
                    hold("none");
                  }}
                >
                  {halt === "none" ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
                </button>
              )}
            </div>
            <p className="stage-caption" aria-live={isTouched ? "polite" : "off"}>
              <span key={caption} className="stage-swap">
                {caption}
              </span>
            </p>
            </div>
            <div className="stage-questions">
              {questions.map((question) => {
                const isActive = question.scene === active;
                return (
                  <Link key={question.scene} href={question.href} prefetch={false} className={cn("stage-question group", !isActive && "invisible")} data-active={isActive ? "" : undefined}>
                    <QuestionPlace topic={question.topic} level={question.level} />
                    <span className="stage-title text-item text-pretty text-foreground">{question.title}</span>
                    <span className="stage-read inline-flex items-center gap-1.5 text-ui font-semibold text-(--stage-link)">
                      {text.read}
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
        <p className="stage-note">{text.note}</p>
      </div>
    </section>
  );
}
