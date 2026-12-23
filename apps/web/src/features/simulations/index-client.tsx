"use client";

import { Check, CircleDot, Play, SearchX } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { doneCount, flowStatus, lastUnfinished, type FlowRef, type FlowStatus } from "./progress";
import { simulationStrings } from "./strings";

// Phần chạy ở trình duyệt của trang Mô phỏng. KHÔNG import layout.ts hay @shared/data/architecture ở đây: file này vào
// chunk JS của một trang khách xem được, nên chỉ nhận qua props những gì trang được phép hiện (id, tên, số bước, toạ độ).

type StatusLabels = Record<FlowStatus, string>;

// Dấu trạng thái ở chân thẻ: ✓ xong, chấm đang chạy dở; chưa chạy thì không vẽ gì (khách và người mới không thấy rác).
export function FlowProgressMark({ id, total, locale }: { id: string; total: number; locale: Locale }) {
  const labels: StatusLabels = simulationStrings(locale).status;
  const store = useProgress();
  const isHydrated = useHydrated();
  const status = isHydrated ? flowStatus(store.sims?.[id], total) : "todo";
  if (status === "todo") return null;
  return (
    <span className={cn("ml-auto inline-flex items-center gap-1.5", status === "done" ? "text-success" : "text-primary")}>
      {status === "done" ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : <CircleDot className="size-3.5" aria-hidden="true" />}
      {labels[status]}
    </span>
  );
}

// Nút chính ở đầu trang: "Tiếp tục <luồng chạy dở gần nhất>, bước n/m", chưa có thì "Bắt đầu <luồng dễ nhất>".
export function ResumeAction({ locale, flows }: { locale: Locale; flows: (FlowRef & { title: string })[] }) {
  const text = simulationStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const resume = isHydrated ? lastUnfinished(flows, store.sims) : null;
  const done = isHydrated ? doneCount(flows, store.sims) : 0;
  const target = flows.find((flow) => flow.id === resume?.id) ?? flows[0];
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button asChild>
        <Link href={localePath(locale, `/architecture/${target.id}/`)}>
          <Play />
          {resume ? text.resume : text.start}
        </Link>
      </Button>
      <span className="min-w-0 text-ui text-muted-foreground">
        <span className="text-foreground">{target.title}</span>
        {resume && <span className="tabular-nums">, {text.resumeAt(resume.step, target.total)}</span>}
      </span>
      {done > 0 && <span className="basis-full text-meta text-muted-foreground tabular-nums">{text.doneOf(done, flows.length)}</span>}
    </div>
  );
}

type Group = { category: string; label: string; flows: { id: string; level: "mid" | "senior" }[] };

// Thanh lọc một hàng (chủ đề dạng tab, cấp độ dạng nhóm nút) dính dưới header, rồi các nhóm thẻ. Thẻ dựng sẵn ở server
// (`cards`), ở đây chỉ chọn thẻ nào hiện. Chưa chạy JS thì mọi thẻ đều hiện.
export function SimulationBrowser({ locale, groups, cards }: { locale: Locale; groups: Group[]; cards: Record<string, ReactNode> }) {
  const text = simulationStrings(locale);
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState<"" | "mid" | "senior">("");
  const total = groups.reduce((sum, group) => sum + group.flows.length, 0);
  const shown = groups
    .filter((group) => !category || group.category === category)
    .map((group) => ({ ...group, flows: group.flows.filter((flow) => !level || flow.level === level) }))
    .filter((group) => group.flows.length > 0);
  const clear = () => (setCategory(""), setLevel(""));
  const tabs = [{ value: "", label: text.allCategories, count: total }, ...groups.map((group) => ({ value: group.category, label: group.label, count: group.flows.length }))];
  const levels: { value: "" | "mid" | "senior"; label: string }[] = [
    { value: "", label: text.allLevels },
    { value: "mid", label: text.level.mid },
    { value: "senior", label: text.level.senior },
  ];

  return (
    <div>
      <div role="toolbar" aria-label={text.filters} className="sticky top-14 z-10 flex items-center gap-4 border-b border-border bg-background">
        <div className="scrollbar-clean -mb-px flex min-w-0 flex-1 gap-5 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.value || "all"}
              type="button"
              onClick={() => setCategory(tab.value)}
              aria-pressed={category === tab.value}
              className={cn(
                "flex h-11 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-ui font-medium whitespace-nowrap transition-colors",
                category === tab.value ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
              <span className="font-medium text-muted-foreground tabular-nums">{tab.count}</span>
            </button>
          ))}
        </div>
        <div className="flex shrink-0 gap-0.5 rounded-lg border border-border bg-card p-0.5" role="group" aria-label={text.levelFilter}>
          {levels.map((item) => (
            <button
              key={item.value || "all"}
              type="button"
              onClick={() => setLevel(level === item.value ? "" : item.value)}
              aria-pressed={level === item.value}
              className={cn(
                "h-7 cursor-pointer rounded-md px-2.5 text-meta font-medium whitespace-nowrap transition-colors sm:px-3",
                level === item.value ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground",
                item.value === "" && "max-sm:hidden",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-start py-12">
          <SearchX className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="mt-4 text-item text-foreground">{text.empty}</p>
          <Button variant="outline" onClick={clear} className="mt-5">
            {text.clear}
          </Button>
        </div>
      ) : (
        shown.map((group) => (
          <section key={group.category} aria-labelledby={`group-${group.category}`} className="mt-8 first:mt-6">
            <h2 id={`group-${group.category}`} className="flex items-baseline gap-2 text-subhead text-foreground">
              {group.label}
              <span className="text-ui font-medium text-muted-foreground tabular-nums">{text.flowCount(group.flows.length)}</span>
            </h2>
            <ul className="mt-3 grid gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:gap-6">
              {group.flows.map((flow) => (
                <li key={flow.id}>{cards[flow.id]}</li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

// Gói tin chạy trên sơ đồ ở đầu trang: lần lượt theo các bước thật của luồng (chỉ toạ độ và màu, không chữ), hai vòng rồi thôi
// để trang mở sẵn không tốn CPU. Giảm chuyển động: không chạy, sơ đồ đứng yên.
export type HeroHop = { x1: number; y1: number; x2: number; y2: number; color: string; isLocal: boolean };
const HOP_MS = 1300;
const HOP_ROUNDS = 2;

function subscribeMotion(onChange: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function HeroPacket({ hops }: { hops: HeroHop[] }) {
  const isReduced = useSyncExternalStore(subscribeMotion, () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
  const [step, setStep] = useState(0);
  const isStill = isReduced || step >= hops.length * HOP_ROUNDS;
  useEffect(() => {
    if (isStill) return;
    const timer = setInterval(() => setStep((value) => value + 1), HOP_MS);
    return () => clearInterval(timer);
  }, [isStill]);
  if (isStill) return null;
  const hop = hops[step % hops.length];
  return (
    <g key={step} aria-hidden="true">
      {hop.isLocal ? (
        <rect x={hop.x2 - 30} y={hop.y2 - 30} width={60} height={60} rx={14} fill="none" stroke={hop.color} strokeWidth={2} className="sim-pulse" />
      ) : (
        <>
          <line x1={hop.x1} y1={hop.y1} x2={hop.x2} y2={hop.y2} stroke={hop.color} strokeWidth={2.5} />
          <circle r={6} fill={hop.color} className="sim-hop" style={{ ["--x1" as string]: `${hop.x1}px`, ["--y1" as string]: `${hop.y1}px`, ["--x2" as string]: `${hop.x2}px`, ["--y2" as string]: `${hop.y2}px` }} />
        </>
      )}
    </g>
  );
}
