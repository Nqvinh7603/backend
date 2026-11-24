"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ArchFlow } from "@shared/data/architecture";
import { Button } from "@/components/ui/button";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { isDarkBrand } from "@/features/posts/tech-logos";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { edgeKey, flowGroups, NODE, orderedFlows, placeFlow, toneOf, TONE_COLOR, type PlacedNode, type Tone } from "./layout";
import { nodeIcon } from "./node-icons";
import { simulationStrings, type SimulationStrings } from "./strings";
import "./simulations.css";

// Trang Mô phỏng hệ thống: chọn một luồng (lưu ở hash của URL), rồi phát từng bước.
// Mỗi bước là một gói chạy dọc mũi tên from → to; tới nơi thì ô sáng nhịp và nhật ký ghi thêm một dòng.

const HOP_MS = 750;
const PLAY_PAUSE_MS = 1500;
const HASH_EVENT = "simulations:hash";

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener(HASH_EVENT, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(HASH_EVENT, onChange);
  };
}

function subscribeMotion(onChange: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function selectFlow(id: string) {
  history.replaceState(history.state, "", `#${id}`);
  window.dispatchEvent(new Event(HASH_EVENT));
}

export function Simulator({ locale, postTitles }: { locale: Locale; postTitles: Record<string, string> }) {
  const text = simulationStrings(locale);
  const hash = useSyncExternalStore(subscribeHash, () => location.hash.slice(1), () => "");
  const isReduced = useSyncExternalStore(subscribeMotion, () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => false);
  const flow = orderedFlows.find((item) => item.id === hash) ?? orderedFlows[0];
  const groups = flowGroups(locale);

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
      <label className="grid gap-1.5 text-sm font-medium text-muted-foreground lg:hidden">
        {text.pick}
        <select
          value={flow.id}
          onChange={(event) => selectFlow(event.target.value)}
          className="h-11 w-full rounded-xl bg-card px-3 text-base text-foreground shadow-card ring-1 ring-black/3 outline-none focus-visible:ring-2 focus-visible:ring-ring dark:ring-white/10"
        >
          {groups.map((group) => (
            <optgroup key={group.category} label={group.label}>
              {group.flows.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title[locale]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <nav className="hidden lg:block" aria-label={text.pick}>
        {groups.map((group) => (
          <div key={group.category} className="mb-5 last:mb-0">
            <h2 className="px-3 text-sm font-semibold text-foreground">{group.label}</h2>
            <ul className="mt-1 grid gap-0.5">
              {group.flows.map((item) => {
                const isCurrent = item.id === flow.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      aria-current={isCurrent ? "true" : undefined}
                      onClick={(event) => {
                        event.preventDefault();
                        selectFlow(item.id);
                      }}
                      className={cn(
                        "flex min-h-10 items-center rounded-xl px-3 py-2 text-sm leading-snug transition-colors",
                        isCurrent ? "bg-primary-light font-semibold text-primary dark:bg-primary/15" : "text-muted-foreground hover:bg-item-hover hover:text-foreground",
                      )}
                    >
                      {item.title[locale]}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <Stage key={flow.id} flow={flow} locale={locale} text={text} isReduced={isReduced} postTitle={postTitles[flow.post]} />
    </div>
  );
}

function Stage({ flow, locale, text, isReduced, postTitle }: { flow: ArchFlow; locale: Locale; text: SimulationStrings; isReduced: boolean; postTitle?: string }) {
  const layout = useMemo(() => placeFlow(flow), [flow]);
  const last = flow.steps.length - 1;
  const [current, setCurrent] = useState(0);
  const [run, setRun] = useState(0); // tăng mỗi lần phát một bước, để phát lại cả khi bấm đúng bước đang xem
  const [arrivedRun, setArrivedRun] = useState(-1);
  const [isPlaying, setPlaying] = useState(false);
  const packet = useRef<SVGCircleElement>(null);
  const logBox = useRef<HTMLOListElement>(null);
  const diagramBox = useRef<HTMLDivElement>(null);

  const step = flow.steps[current];
  const tone = toneOf(step);
  const isLocal = step.from === step.to;
  const edge = isLocal ? undefined : layout.edges.get(edgeKey(step));
  // Giảm chuyển động hoặc bước xử lý tại chỗ: không có gói chạy, coi như đã tới ngay.
  const hasArrived = isReduced || isLocal || arrivedRun === run;

  const go = (index: number) => {
    setCurrent(Math.max(0, Math.min(last, index)));
    setRun((value) => value + 1);
  };

  // Chạy gói dọc mũi tên bằng requestAnimationFrame, ghi thẳng vào thuộc tính SVG để không render lại mỗi khung hình.
  useEffect(() => {
    if (isReduced || !edge) return;
    const dot = packet.current;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / HOP_MS, 1);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      dot?.setAttribute("cx", `${edge.x1 + (edge.x2 - edge.x1) * eased}`);
      dot?.setAttribute("cy", `${edge.y1 + (edge.y2 - edge.y1) * eased}`);
      if (t < 1) frame = requestAnimationFrame(tick);
      else setArrivedRun(run);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [edge, isReduced, run]);

  // Tự chạy: tới nơi thì nghỉ một nhịp rồi sang bước sau; hết bước thì dừng.
  useEffect(() => {
    if (!isPlaying || !hasArrived) return;
    const timer = setTimeout(() => {
      if (current >= last) setPlaying(false);
      else go(current + 1);
    }, PLAY_PAUSE_MS);
    return () => clearTimeout(timer);
    // go chỉ đọc current và last, đã có trong danh sách.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, hasArrived, current, last]);

  // Phím ← → ở bất kỳ đâu trên trang, trừ khi đang gõ hoặc đang ở ô chọn.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setPlaying(false);
        if (current < last) go(current + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPlaying(false);
        if (current > 0) go(current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, last]);

  // Ở màn hẹp sơ đồ cuộn ngang trong khung của nó: kéo bước đang chạy vào giữa khung.
  const focusX = edge ? (edge.x1 + edge.x2) / 2 : (layout.byId.get(step.to)?.x ?? 0);
  useEffect(() => {
    const box = diagramBox.current;
    if (!box || box.scrollWidth <= box.clientWidth) return;
    const left = (focusX / layout.width) * box.scrollWidth - box.clientWidth / 2;
    box.scrollTo({ left, behavior: isReduced ? "auto" : "smooth" });
  }, [focusX, layout.width, isReduced]);

  const logCount = hasArrived ? current + 1 : current;
  useEffect(() => {
    const box = logBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [logCount]);

  // Bấm tay thì dừng tự chạy.
  const jump = (index: number) => {
    setPlaying(false);
    go(index);
  };

  const togglePlay = () => {
    if (isPlaying) return setPlaying(false);
    if (current >= last) go(0);
    else if (hasArrived) go(current + 1);
    setPlaying(true);
  };

  const label = (id: string) => layout.byId.get(id)?.label[locale] ?? id;
  const postHref = localePath(locale, `/posts/${flow.post}/`);

  return (
    <section className="min-w-0 rounded-2xl bg-card shadow-card ring-1 ring-black/3 dark:ring-white/10" aria-labelledby="sim-flow-title">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-4 pt-5 sm:px-6">
        <h2 id="sim-flow-title" className="text-lg leading-snug font-bold text-foreground sm:text-xl">
          {flow.title[locale]}
        </h2>
        <LevelMeter level={flow.level} label={text.level[flow.level]} className="mt-1" />
      </header>

      <div ref={diagramBox} className="mx-3 mt-4 overflow-x-auto rounded-xl bg-background sm:mx-5">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="mx-auto block w-full"
          style={{ minWidth: Math.round(layout.width * 0.78), maxWidth: Math.round(layout.width * 1.25) }}
          role="img"
          aria-label={flow.title[locale]}
        >
          <defs>
            <filter id="sim-glow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <marker id="sim-arrow-idle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" className="fill-border-strong dark:fill-muted-foreground/50" />
            </marker>
            {(Object.keys(TONE_COLOR) as Tone[]).map((key) => (
              <marker key={key} id={`sim-arrow-${key}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill={TONE_COLOR[key]} />
              </marker>
            ))}
          </defs>

          {[...layout.edges.values()].map((item) => {
            const isActive = item === edge;
            const isAsync = flow.steps.some((other) => edgeKey(other) === item.key && other.kind === "async");
            return (
              <line
                key={item.key}
                x1={item.x1}
                y1={item.y1}
                x2={item.x2}
                y2={item.y2}
                stroke={isActive ? TONE_COLOR[tone] : undefined}
                className={cn("transition-[stroke,stroke-width] duration-300", !isActive && "stroke-border-strong dark:stroke-muted-foreground/40", isActive && tone === "async" && "sim-edge-async")}
                strokeWidth={isActive ? 2.5 : 1.5}
                strokeDasharray={(isActive && tone === "async") || (!isActive && isAsync) ? "6 5" : undefined}
                markerEnd={`url(#sim-arrow-${isActive ? tone : "idle"})`}
              />
            );
          })}

          {layout.nodes.map((node) => (
            <FlowNode
              key={node.id}
              node={node}
              locale={locale}
              tone={tone}
              isActive={node.id === step.from || node.id === step.to}
              pulseKey={hasArrived && node.id === step.to ? run : undefined}
            />
          ))}

          {edge && <StepBadge x={(edge.x1 + edge.x2) / 2} y={(edge.y1 + edge.y2) / 2} tone={tone} index={current + 1} />}
          {!edge && <StepBadge x={layout.byId.get(step.to)!.x + NODE / 2} y={layout.byId.get(step.to)!.y - NODE / 2} tone={tone} index={current + 1} />}

          {edge && !isReduced && !hasArrived && <circle ref={packet} cx={edge.x1} cy={edge.y1} r="6" fill={TONE_COLOR[tone]} filter="url(#sim-glow)" />}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 sm:px-6">
        <Button variant="outline" size="icon-lg" className="rounded-xl bg-card" onClick={() => jump(current - 1)} disabled={current === 0} aria-label={text.prev}>
          <ChevronLeft />
        </Button>
        <Button size="lg" className="h-9 rounded-xl px-3.5 font-semibold" onClick={() => jump(current + 1)} disabled={current === last}>
          {text.next}
          <ChevronRight data-icon="inline-end" />
        </Button>
        <Button variant="outline" size="lg" className="h-9 rounded-xl bg-card px-3 font-semibold" onClick={togglePlay} aria-pressed={isPlaying}>
          {isPlaying ? <Pause /> : <Play />}
          {isPlaying ? text.pause : text.play}
        </Button>
        <Button variant="ghost" size="icon-lg" className="rounded-xl" onClick={() => jump(0)} aria-label={text.restart} title={text.restart}>
          <RotateCcw />
        </Button>
        <span className="ml-auto text-sm font-medium text-muted-foreground tabular-nums">{text.step(current + 1, flow.steps.length)}</span>
      </div>
      <p className="sr-only" aria-live="polite">
        {text.step(current + 1, flow.steps.length)}: {step.text[locale]}
      </p>

      <div className="grid gap-4 px-4 pt-4 sm:px-6 md:grid-cols-2">
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-[#0b1220] ring-1 ring-white/5">
          <p className="border-b border-white/8 px-3.5 py-2 font-mono text-[11px] text-slate-400">{text.log}</p>
          <ol ref={logBox} className="scrollbar-clean flex h-60 flex-col gap-1.5 overflow-y-auto px-3.5 py-3 font-mono text-[12px] leading-5 text-slate-300 md:h-auto md:max-h-[22rem] md:min-h-60 md:flex-1" aria-hidden="true">
            {logCount === 0 && <li className="text-slate-500">{text.logEmpty}</li>}
            {flow.steps.slice(0, logCount).map((item, index) => {
              const color = TONE_COLOR[toneOf(item)];
              return (
                <li key={index} className={cn("grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2", index === logCount - 1 && "sim-log-line")}>
                  <span className="text-slate-500 tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                  <span className="min-w-0">
                    <span style={{ color }}>
                      {item.from === item.to ? `${label(item.from)} (${text.local})` : `${label(item.from)} → ${label(item.to)}`}
                    </span>
                    <span className="block break-words text-slate-200">{item.text[locale]}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{text.steps}</h3>
          <ol className="mt-2 grid gap-0.5">
            {flow.steps.map((item, index) => {
              const state = index < current ? "done" : index === current ? "current" : "todo";
              const itemTone = toneOf(item);
              return (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => jump(index)}
                    aria-current={state === "current" ? "step" : undefined}
                    className={cn(
                      "-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-xl px-2 py-1.5 text-left text-sm leading-snug transition-colors",
                      state === "current" ? "bg-primary-light font-medium text-foreground dark:bg-primary/15" : "hover:bg-item-hover",
                      state === "done" && "text-foreground/80",
                      state === "todo" && "text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-px flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ring-1",
                        state === "current" ? "text-white ring-transparent" : "ring-border-strong",
                      )}
                      style={state === "current" ? { background: itemTone === "ok" ? "var(--primary)" : TONE_COLOR[itemTone] } : state === "done" ? { color: TONE_COLOR[itemTone] } : undefined}
                    >
                      {index + 1}
                    </span>
                    <span>{item.text[locale]}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 px-4 pt-4 text-xs text-muted-foreground sm:px-6">
        <Legend tone="ok" label={text.legendOk} />
        <Legend tone="fail" label={text.legendFail} />
        <Legend tone="async" label={text.legendAsync} />
        <li className="hidden lg:ml-auto lg:block">{text.keys}</li>
      </ul>

      <footer className="mt-5 rounded-b-2xl border-t border-border bg-muted/50 px-4 py-4 sm:px-6 sm:py-5 dark:bg-white/3">
        <h3 className="text-sm font-semibold text-foreground">{text.takeaway}</h3>
        <p className="mt-1 max-w-3xl leading-7 text-foreground/85">{flow.takeaway[locale]}</p>
        <Link href={postHref} className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
          {postTitle ? `${text.readPost}: ${postTitle}` : text.readPost}
          <ArrowRight className="size-4 shrink-0" />
        </Link>
      </footer>
    </section>
  );
}

function FlowNode({ node, locale, tone, isActive, pulseKey }: { node: PlacedNode; locale: Locale; tone: Tone; isActive: boolean; pulseKey?: number }) {
  const icon = nodeIcon(node);
  const stroke = isActive ? (tone === "ok" ? "var(--primary)" : TONE_COLOR[tone]) : undefined;
  return (
    <g transform={`translate(${node.x - NODE / 2} ${node.y - NODE / 2})`}>
      <rect
        width={NODE}
        height={NODE}
        rx="14"
        className={cn("fill-card transition-[stroke,stroke-width] duration-300", !isActive && "stroke-border-strong dark:stroke-white/15")}
        stroke={stroke}
        strokeWidth={isActive ? 2.5 : 1.25}
        style={{ filter: "drop-shadow(0 2px 6px rgb(0 0 0 / 0.08))" }}
      />
      {"logo" in icon ? (
        <svg x="14" y="14" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path d={icon.logo.path} fill={isDarkBrand(icon.logo.hex) ? "var(--foreground)" : `#${icon.logo.hex}`} />
        </svg>
      ) : (
        <icon.Icon x={14} y={14} width={24} height={24} strokeWidth={1.75} className="text-foreground/80" aria-hidden="true" />
      )}
      <text x={NODE / 2} y={NODE + 17} textAnchor="middle" className="sim-label fill-foreground text-[12.5px] font-semibold">
        {node.label[locale]}
      </text>
      {node.sub && (
        <text x={NODE / 2} y={NODE + 32} textAnchor="middle" className="sim-label fill-muted-foreground text-[11px]">
          {node.sub}
        </text>
      )}
      {pulseKey !== undefined && <rect key={pulseKey} width={NODE} height={NODE} rx="14" className="sim-pulse fill-none" stroke={stroke ?? "var(--primary)"} strokeWidth="2" opacity="0" />}
    </g>
  );
}

function StepBadge({ x, y, tone, index }: { x: number; y: number; tone: Tone; index: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <circle r="11" fill={tone === "ok" ? "var(--primary)" : TONE_COLOR[tone]} className="stroke-background" strokeWidth="3" />
      <text y="4" textAnchor="middle" className="fill-white text-[11px] font-bold tabular-nums">
        {index}
      </text>
    </g>
  );
}

function Legend({ tone, label }: { tone: Tone; label: string }) {
  return (
    <li className="inline-flex items-center gap-2">
      <svg width="22" height="6" aria-hidden="true">
        <line x1="1" y1="3" x2="21" y2="3" stroke={TONE_COLOR[tone]} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={tone === "async" ? "4 4" : undefined} />
      </svg>
      {label}
    </li>
  );
}
