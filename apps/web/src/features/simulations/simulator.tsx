"use client";

import { reportSimulationDone } from "@/features/activation/use-onboarding";
import { useCurrentUser } from "@/features/auth/current-user";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ArchFlow } from "@shared/data/architecture";
import { Button } from "@/components/ui/button";
import { isDarkBrand } from "@/features/posts/tech-logos";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { edgeKey, LABEL_Y, MIN_SCALE, NODE, orderedFlows, SIM_TEXT, SUB_Y, placeFlow, stepNumbers, toneOf, TONE_COLOR, type PlacedNode, type Tone } from "./layout";
import { nodeIcon } from "./node-icons";
import { simulationStrings, type SimulationStrings } from "./strings";
import "./simulations.css";

// Một luồng mô phỏng (kiểu debugger), mỗi luồng một URL /architecture/<id>/: sơ đồ giữa, các bước bên phải,
// nhật ký request bên dưới, rồi phát từng bước. Số trên mũi tên của sơ đồ trùng số trong danh sách bước.
// Mỗi bước là một gói chạy dọc mũi tên from → to; tới nơi thì ô sáng nhịp và nhật ký ghi thêm một dòng.

const HOP_MS = 750;
const PLAY_PAUSE_MS = 1500;

function subscribeMotion(onChange: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function Simulator({ locale, flowId, postTitle }: { locale: Locale; flowId: string; postTitle?: string }) {
  const text = simulationStrings(locale);
  const isReduced = useSyncExternalStore(subscribeMotion, () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => false);
  const flow = orderedFlows.find((item) => item.id === flowId) ?? orderedFlows[0];
  return <Stage key={flow.id} flow={flow} locale={locale} text={text} isReduced={isReduced} postTitle={postTitle} />;
}

// Trang cũ dùng #id của luồng (/architecture/#cache-aside): chuyển sang URL riêng của luồng.
export function LegacyHashRedirect({ locale }: { locale: Locale }) {
  const router = useRouter();
  useEffect(() => {
    const id = location.hash.slice(1);
    if (orderedFlows.some((flow) => flow.id === id)) router.replace(localePath(locale, `/architecture/${id}/`));
  }, [locale, router]);
  return null;
}

function Stage({ flow, locale, text, isReduced, postTitle }: { flow: ArchFlow; locale: Locale; text: SimulationStrings; isReduced: boolean; postTitle?: string }) {
  const layout = useMemo(() => placeFlow(flow), [flow]);
  const numbers = useMemo(() => stepNumbers(flow), [flow]);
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

  // Tới bước cuối là bước (c) của danh sách "Bắt đầu" (chỉ thành viên; API lưu một lần).
  const { user } = useCurrentUser();
  const isSignedIn = Boolean(user);
  useEffect(() => {
    if (isSignedIn && last > 0 && current === last) reportSimulationDone(flow.id);
  }, [isSignedIn, current, last, flow.id]);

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
    <section className="mt-6 min-w-0 border border-border bg-card" aria-labelledby="sim-flow-title">
      <div className="grid xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 p-3 sm:p-4">
          <div className="flex items-center justify-end gap-4 px-1 pb-2">
            <h2 id="sim-flow-title" className="sr-only">
              {flow.title[locale]}
            </h2>
            <span className="figure-label shrink-0 tabular-nums">{text.step(current + 1, flow.steps.length)}</span>
          </div>
          <div ref={diagramBox} className="overflow-x-auto bg-background">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="mx-auto block w-full"
          style={{ minWidth: Math.ceil(layout.width * MIN_SCALE), maxWidth: Math.round(layout.width * 1.25) }}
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

          {[...layout.edges.values()]
            .filter((item) => item !== edge)
            .map((item) => (
              <EdgeNumbers key={item.key} x={(item.x1 + item.x2) / 2} y={(item.y1 + item.y2) / 2} numbers={numbers.byEdge.get(item.key) ?? []} />
            ))}
          {layout.nodes
            .filter((node) => numbers.byNode.has(node.id) && !(isLocal && node.id === step.to))
            .map((node) => (
              <EdgeNumbers key={node.id} x={node.x + NODE / 2} y={node.y - NODE / 2} numbers={numbers.byNode.get(node.id) ?? []} />
            ))}

          {edge && <StepBadge x={(edge.x1 + edge.x2) / 2} y={(edge.y1 + edge.y2) / 2} tone={tone} index={current + 1} />}
          {!edge && <StepBadge x={layout.byId.get(step.to)!.x + NODE / 2} y={layout.byId.get(step.to)!.y - NODE / 2} tone={tone} index={current + 1} />}

          {edge && !isReduced && !hasArrived && <circle ref={packet} cx={edge.x1} cy={edge.y1} r="6" fill={TONE_COLOR[tone]} filter="url(#sim-glow)" />}
        </svg>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <Button variant="outline" size="icon" onClick={() => jump(current - 1)} disabled={current === 0} aria-label={text.prev}>
              <ChevronLeft />
            </Button>
            <Button onClick={() => jump(current + 1)} disabled={current === last}>
              {text.next}
              <ChevronRight data-icon="inline-end" />
            </Button>
            <Button variant="outline" onClick={togglePlay} aria-pressed={isPlaying}>
              {isPlaying ? <Pause /> : <Play />}
              {isPlaying ? text.pause : text.play}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => jump(0)} aria-label={text.restart} title={text.restart}>
              <RotateCcw />
            </Button>
            <ul className="ml-auto hidden flex-wrap gap-x-4 gap-y-1 text-ui text-muted-foreground md:flex">
              <Legend tone="ok" label={text.legendOk} />
              <Legend tone="fail" label={text.legendFail} />
              <Legend tone="async" label={text.legendAsync} />
            </ul>
          </div>
          <p className="sr-only" aria-live="polite">
            {text.step(current + 1, flow.steps.length)}: {step.text[locale]}
          </p>
        </div>

        <div className="min-w-0 border-t border-border p-4 xl:border-t-0 xl:border-l">
          <h3 className="px-1 text-ui font-bold text-foreground">{text.steps}</h3>
          <ol className="mt-2 grid gap-1">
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
                      "flex w-full cursor-pointer items-start gap-3 px-2 py-2 text-left text-ui leading-snug transition-colors",
                      state === "current" ? "bg-primary-light font-medium text-foreground" : "hover:bg-item-hover",
                      state === "done" && "text-foreground",
                      state === "todo" && "text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn("mt-px flex size-6 shrink-0 items-center justify-center text-meta font-semibold tabular-nums", state === "current" ? "text-white" : "border border-border-strong")}
                      style={state === "current" ? { background: itemTone === "ok" ? "var(--primary)" : TONE_COLOR[itemTone], color: itemTone === "ok" ? "var(--primary-foreground)" : "#fff" } : state === "done" ? { color: TONE_COLOR[itemTone] } : undefined}
                    >
                      {index + 1}
                    </span>
                    <span>{item.text[locale]}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 hidden px-1 text-meta text-muted-foreground lg:block">{text.keys}</p>
        </div>
      </div>

      <div className="border-t border-border">
        <p className="flex h-9 items-center border-b border-white/8 bg-terminal px-4 font-mono text-meta text-slate-400">{text.log}</p>
        <ol ref={logBox} className="scrollbar-clean flex h-44 flex-col gap-1.5 overflow-y-auto bg-terminal px-4 py-3 font-mono text-meta leading-5 text-slate-300" aria-hidden="true">
          {logCount === 0 && <li className="text-slate-400">{text.logEmpty}</li>}
          {flow.steps.slice(0, logCount).map((item, index) => {
            const color = TONE_COLOR[toneOf(item)];
            return (
              <li key={index} className={cn("grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2", index === logCount - 1 && "sim-log-line")}>
                <span className="text-slate-400 tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                  <span style={{ color }}>{item.from === item.to ? `${label(item.from)} (${text.local})` : `${label(item.from)} → ${label(item.to)}`}</span>
                  <span className="block break-words text-slate-200">{item.text[locale]}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <footer className="border-t border-border px-4 py-5 sm:px-6">
        <h3 className="text-ui font-bold text-foreground">{text.takeaway}</h3>
        <p className="mt-1 max-w-3xl text-lead text-foreground">{flow.takeaway[locale]}</p>
        <Link href={postHref} className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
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
        className={cn("fill-card transition-[stroke,stroke-width] duration-300", !isActive && "stroke-border-strong dark:stroke-white/15")}
        stroke={stroke}
        strokeWidth={isActive ? 2.5 : 1.25}
      />
      {"logo" in icon ? (
        <svg x="14" y="14" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path d={icon.logo.path} fill={isDarkBrand(icon.logo.hex) ? "var(--foreground)" : `#${icon.logo.hex}`} />
        </svg>
      ) : (
        <icon.Icon x={14} y={14} width={24} height={24} strokeWidth={1.75} className="text-foreground" aria-hidden="true" />
      )}
      <text x={NODE / 2} y={LABEL_Y} textAnchor="middle" fontSize={SIM_TEXT} className="sim-label fill-foreground font-semibold">
        {node.label[locale]}
      </text>
      {node.sub && (
        <text x={NODE / 2} y={SUB_Y} textAnchor="middle" fontSize={SIM_TEXT} className="sim-label fill-muted-foreground font-medium">
          {node.sub}
        </text>
      )}
      {pulseKey !== undefined && <rect key={pulseKey} width={NODE} height={NODE} className="sim-pulse fill-none" stroke={stroke ?? "var(--primary)"} strokeWidth="2" opacity="0" />}
    </g>
  );
}

function StepBadge({ x, y, tone, index }: { x: number; y: number; tone: Tone; index: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <circle r="12" fill={tone === "ok" ? "var(--primary)" : TONE_COLOR[tone]} className="stroke-background" strokeWidth="3" />
      <text y="4.5" textAnchor="middle" fontSize={SIM_TEXT} className="fill-white font-bold tabular-nums">
        {index}
      </text>
    </g>
  );
}

// Số các bước đi qua một mũi tên (hoặc xử lý tại một ô), chữ nhỏ trên nền trang để đọc được khi đè lên đường kẻ.
function EdgeNumbers({ x, y, numbers }: { x: number; y: number; numbers: number[] }) {
  if (!numbers.length) return null;
  const label = numbers.join(", ");
  const width = 10 + label.length * 7.5;
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <rect x={-width / 2} y={-10} width={width} height={20} className="fill-background stroke-border-strong dark:stroke-white/15" strokeWidth="1" />
      <text y="4.5" textAnchor="middle" fontSize={SIM_TEXT} className="fill-muted-foreground font-semibold tabular-nums">
        {label}
      </text>
    </g>
  );
}

function Legend({ tone, label }: { tone: Tone; label: string }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <svg width="22" height="6" aria-hidden="true">
        <line x1="1" y1="3" x2="21" y2="3" stroke={TONE_COLOR[tone]} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={tone === "async" ? "4 4" : undefined} />
      </svg>
      {label}
    </li>
  );
}
