"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { siApachekafka, siNginx, siPostgresql, siRedis, siSpringboot } from "simple-icons";
import { cn } from "@/lib/utils";
import type { Locale } from "@/lib/i18n";

// Mô phỏng một hệ thống ví điện tử thu nhỏ ở đầu trang chủ: request chạy qua gateway, service, cache, database, Kafka.
// Bốn kịch bản nối nhau thành vòng lặp; mỗi chặng là một gói chạy dọc đường nối, tới nơi thì nút sáng lên và log ghi một dòng.

type NodeId = "client" | "gateway" | "service" | "redis" | "postgres" | "kafka" | "notify";
type Tone = "ok" | "warn" | "event";
type Hop = { from: NodeId; to: NodeId; tone: Tone; log?: string };
type Scenario = { title: string; hops: Hop[] };

const NODES: Record<NodeId, { x: number; y: number; label: string; icon?: { path: string; hex: string } }> = {
  client: { x: 50, y: 150, label: "Client" },
  gateway: { x: 185, y: 150, label: "Gateway", icon: siNginx },
  service: { x: 330, y: 150, label: "wallet", icon: siSpringboot },
  redis: { x: 490, y: 52, label: "Redis", icon: siRedis },
  postgres: { x: 490, y: 150, label: "Postgres", icon: siPostgresql },
  kafka: { x: 330, y: 252, label: "Kafka", icon: siApachekafka },
  notify: { x: 490, y: 252, label: "Notify" },
};
const EDGES: [NodeId, NodeId][] = [
  ["client", "gateway"],
  ["gateway", "service"],
  ["service", "redis"],
  ["service", "postgres"],
  ["service", "kafka"],
  ["kafka", "notify"],
];

const TONE_COLOR: Record<Tone, string> = { ok: "var(--signal-ok)", warn: "var(--signal-warn)", event: "var(--signal-event)" };
const HOP_MS = 700;

function scenarios(locale: Locale): Scenario[] {
  const vi = locale === "vi";
  return [
    {
      title: "GET /accounts/42/balance",
      hops: [
        { from: "client", to: "gateway", tone: "ok" },
        { from: "gateway", to: "service", tone: "ok", log: vi ? "gateway: JWT hợp lệ, rate limit còn 9/10" : "gateway: JWT valid, rate limit 9/10 left" },
        { from: "service", to: "redis", tone: "ok", log: vi ? "redis: cache hit balance:42 (2 ms)" : "redis: cache hit balance:42 (2 ms)" },
        { from: "redis", to: "service", tone: "ok" },
        { from: "service", to: "gateway", tone: "ok" },
        { from: "gateway", to: "client", tone: "ok", log: "200 OK · 4 ms" },
      ],
    },
    {
      title: "GET /accounts/77/balance",
      hops: [
        { from: "client", to: "gateway", tone: "ok" },
        { from: "gateway", to: "service", tone: "ok" },
        { from: "service", to: "redis", tone: "warn", log: vi ? "redis: cache miss balance:77" : "redis: cache miss balance:77" },
        { from: "service", to: "postgres", tone: "ok", log: vi ? "postgres: SELECT balance (11 ms)" : "postgres: SELECT balance (11 ms)" },
        { from: "service", to: "redis", tone: "ok", log: vi ? "redis: SET balance:77 TTL 60s" : "redis: SET balance:77 TTL 60s" },
        { from: "service", to: "gateway", tone: "ok" },
        { from: "gateway", to: "client", tone: "ok", log: "200 OK · 15 ms" },
      ],
    },
    {
      title: "POST /transfers",
      hops: [
        { from: "client", to: "gateway", tone: "ok" },
        { from: "gateway", to: "service", tone: "ok", log: vi ? "Idempotency-Key: k-81f2" : "Idempotency-Key: k-81f2" },
        { from: "service", to: "postgres", tone: "ok", log: vi ? "postgres: 1 transaction: trừ, cộng, ghi outbox" : "postgres: one transaction: debit, credit, outbox row" },
        { from: "service", to: "kafka", tone: "event", log: "kafka: TransferCompleted → wallet.events" },
        { from: "kafka", to: "notify", tone: "event", log: vi ? "notify: đẩy SSE tới người nhận" : "notify: SSE push to receiver" },
        { from: "service", to: "gateway", tone: "ok" },
        { from: "gateway", to: "client", tone: "ok", log: "201 Created · 23 ms" },
      ],
    },
    {
      title: vi ? "POST /transfers (gửi lại)" : "POST /transfers (retry)",
      hops: [
        { from: "client", to: "gateway", tone: "warn", log: vi ? "client timeout, gửi lại cùng key k-81f2" : "client timed out, resends key k-81f2" },
        { from: "gateway", to: "service", tone: "warn" },
        { from: "service", to: "postgres", tone: "warn", log: vi ? "postgres: key đã có, trả kết quả cũ, không trừ lần hai" : "postgres: key exists, replay stored result, no second debit" },
        { from: "service", to: "gateway", tone: "ok" },
        { from: "gateway", to: "client", tone: "ok", log: vi ? "201 Created (phát lại) · 6 ms" : "201 Created (replayed) · 6 ms" },
      ],
    },
  ];
}

type LogLine = { id: number; text: string; tone: Tone };

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function RequestFlow({ locale, caption }: { locale: Locale; caption: string }) {
  const list = useMemo(() => scenarios(locale), [locale]);
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [hopIndex, setHopIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [lit, setLit] = useState<NodeId | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const isStatic = useSyncExternalStore(subscribeReducedMotion, () => matchMedia(REDUCED_MOTION).matches, () => false);
  const lineId = useRef(0);

  // Một vòng requestAnimationFrame: chạy gói dọc chặng hiện tại, tới nơi thì sáng nút, ghi log, sang chặng kế.
  useEffect(() => {
    if (isStatic) return;
    let frame = 0;
    let start = performance.now();
    let scenario = scenarioIndex;
    let hop = hopIndex;
    const tick = (now: number) => {
      const t = Math.min((now - start) / HOP_MS, 1);
      setProgress(t);
      if (t >= 1) {
        const current = list[scenario].hops[hop];
        setLit(current.to);
        if (current.log) {
          const line = { id: ++lineId.current, text: current.log, tone: current.tone };
          setLogs((previous) => [...previous.slice(-4), line]);
        }
        hop += 1;
        if (hop >= list[scenario].hops.length) {
          hop = 0;
          scenario = (scenario + 1) % list.length;
          setScenarioIndex(scenario);
          start = now + 900;
        } else {
          start = now + 120;
        }
        setHopIndex(hop);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Chỉ khởi động một lần; vị trí hiện tại nằm trong biến cục bộ của vòng lặp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStatic, list]);

  const scenario = list[scenarioIndex];
  const hop = scenario.hops[hopIndex];
  const from = NODES[hop.from];
  const to = NODES[hop.to];
  const packet = { x: from.x + (to.x - from.x) * ease(progress), y: from.y + (to.y - from.y) * ease(progress) };
  const activeEdge = (a: NodeId, b: NodeId) => (hop.from === a && hop.to === b) || (hop.from === b && hop.to === a);

  return (
    <figure className="relative min-w-0" aria-label={caption}>
      <div className="figure-frame">
      <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2.5 text-[13px]">
        <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2.5 rounded-full bg-success" />
          </span>
          {caption}
        </span>
        <code className="figure-label truncate">{scenario.title}</code>
      </div>
      <svg viewBox="0 0 540 300" className="block w-full px-2 py-3" role="img" aria-label={caption}>
        <defs>
          <filter id="packet-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {EDGES.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            x1={NODES[a].x}
            y1={NODES[a].y}
            x2={NODES[b].x}
            y2={NODES[b].y}
            className={cn("transition-[stroke,stroke-width] duration-300", activeEdge(a, b) && !isStatic ? "stroke-primary" : "stroke-border-strong")}
            strokeWidth={activeEdge(a, b) && !isStatic ? 2.5 : 1.5}
            strokeDasharray={a === "service" && b === "kafka" ? "6 5" : a === "kafka" ? "6 5" : undefined}
          />
        ))}
        {(Object.keys(NODES) as NodeId[]).map((id) => (
          <FlowNode key={id} id={id} isLit={lit === id && !isStatic} />
        ))}
        {!isStatic && <rect x={packet.x - 6} y={packet.y - 6} width="12" height="12" style={{ fill: TONE_COLOR[hop.tone] }} filter="url(#packet-glow)" />}
      </svg>
      </div>
      <ol className="flex h-[124px] flex-col justify-end gap-1 overflow-hidden bg-terminal px-3.5 py-3 font-mono text-[12px] leading-5 text-slate-300" aria-live="off">
        {(isStatic ? staticLogs(list) : logs).map((line) => (
          <li key={line.id} className="log-line flex gap-2 truncate">
            <span style={{ color: TONE_COLOR[line.tone] }}>›</span>
            <span className="truncate">{line.text}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function FlowNode({ id, isLit }: { id: NodeId; isLit: boolean }) {
  const node = NODES[id];
  const size = 52;
  return (
    <g transform={`translate(${node.x - size / 2} ${node.y - size / 2})`}>
      <rect width={size} height={size} className={cn("fill-card transition-[stroke] duration-300", isLit ? "stroke-primary" : "stroke-border-strong")} strokeWidth={isLit ? 2.5 : 1.25} />
      {node.icon ? (
        <svg x="14" y="10" width="24" height="24" viewBox="0 0 24 24">
          <path d={node.icon.path} fill={`#${node.icon.hex}`} className={id === "kafka" ? "fill-foreground" : undefined} />
        </svg>
      ) : (
        <Fragment>
          {id === "client" ? (
            <g transform="translate(18 10)" fill="none" className="stroke-foreground" strokeWidth="2" strokeLinecap="round">
              <rect x="1" y="0" width="14" height="24" rx="3" />
              <path d="M6 19.5h4" />
            </g>
          ) : (
            <g transform="translate(14 11)" fill="none" className="stroke-foreground" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </g>
          )}
        </Fragment>
      )}
      <text x={size / 2} y={size + 17} textAnchor="middle" className="fill-muted-foreground text-[12px] font-medium">
        {node.label}
      </text>
      {isLit && <rect width={size} height={size} className="flow-pulse fill-none stroke-primary" strokeWidth="2" />}
    </g>
  );
}

function ease(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

function staticLogs(list: Scenario[]): LogLine[] {
  return list[2].hops.flatMap((hop, index) => (hop.log ? [{ id: index, text: hop.log, tone: hop.tone }] : []));
}
