import Link from "next/link";
import type { ArchFlow } from "@shared/data/architecture";
import { FlowDiagram } from "@/features/previews/flow-diagram";
import { localePath, type Locale } from "@/lib/i18n";
import { ResumeAction, HeroPacket, type HeroHop } from "./index-client";
import { edgeKey, flowDiagram, orderedFlows, placeFlow, toneOf, TONE_COLOR } from "./layout";
import { simulationStrings } from "./strings";
import "./simulations.css";

// Luồng chạy thử ở đầu trang: request đi client → service → Redis / DB, đúng sơ đồ và thứ tự bước của luồng cache-aside.
export const HERO_FLOW = "cache-aside";

// Đầu trang Mô phỏng: tên, một câu, ba con số đếm từ dữ liệu, nút Bắt đầu / Tiếp tục; từ md có sơ đồ thật của một luồng
// với gói tin chạy theo các bước (chỉ mũi tên và màu, không chữ của bước). Từ 14/12/2026 là dải navy (.hub-band, cùng ngôn
// ngữ trang Bài tập): token chữ / kẻ / nút đặt lại cho nền tối, sơ đồ nằm trong khung --band-panel.
export function SimulationsHero({ locale, flows }: { locale: Locale; flows: ArchFlow[] }) {
  const text = simulationStrings(locale);
  const flow = orderedFlows.find((item) => item.id === HERO_FLOW) ?? orderedFlows[0];
  const layout = placeFlow(flow);
  const hops: HeroHop[] = flow.steps.map((step) => {
    const tone = toneOf(step);
    const color = tone === "ok" ? "var(--primary)" : TONE_COLOR[tone];
    const edge = layout.edges.get(edgeKey(step));
    const node = layout.byId.get(step.to)!;
    return edge ? { x1: edge.x1, y1: edge.y1, x2: edge.x2, y2: edge.y2, color, isLocal: false } : { x1: node.x, y1: node.y, x2: node.x, y2: node.y, color, isLocal: true };
  });
  const stats = [
    { value: flows.length, label: text.stats.flows },
    { value: flows.reduce((sum, item) => sum + item.steps.length, 0), label: text.stats.steps },
    { value: new Set(flows.map((item) => item.category)).size, label: text.stats.groups },
  ];

  return (
    <header className="hub-band relative overflow-hidden">
      <div className="relative grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] xl:grid-cols-[minmax(0,1fr)_34rem]">
        <div className="flex min-w-0 flex-col justify-center p-6 sm:p-8 xl:p-10">
          <h1 className="text-title-sm text-foreground sm:text-title">{text.title}</h1>
          <p className="mt-3 max-w-[36rem] text-lead text-muted-foreground">{text.body}</p>
          <dl className="mt-6 grid grid-cols-3 border-y border-border">
            {stats.map((stat) => (
              <div key={stat.label} className="flex h-[4.5rem] min-w-0 flex-col-reverse justify-center gap-0.5 border-border not-first:border-l not-first:pl-3 sm:not-first:pl-5">
                <dt className="truncate text-meta text-muted-foreground">{stat.label}</dt>
                <dd className="text-stat text-foreground tabular-nums">{stat.value}</dd>
              </div>
            ))}
          </dl>
          <ResumeAction locale={locale} flows={flows.map((item) => ({ id: item.id, title: item.title[locale], total: item.steps.length }))} />
        </div>
        <figure className="m-5 hidden min-w-0 border border-border bg-(--band-panel) md:block sm:m-8 lg:ml-0">
          <figcaption className="flex items-center justify-between gap-4 border-b border-border px-4 py-2.5">
            <span className="figure-label">{text.playing}</span>
            <Link href={localePath(locale, `/architecture/${flow.id}/`)} className="truncate text-meta font-medium text-muted-foreground hover:text-primary">
              {flow.title[locale]}
            </Link>
          </figcaption>
          <div className="mx-auto max-w-[34rem] px-4 py-5 lg:py-8">
            <FlowDiagram diagram={flowDiagram(flow, locale)} label={flow.title[locale]} fit>
              <HeroPacket hops={hops} />
            </FlowDiagram>
          </div>
        </figure>
      </div>
    </header>
  );
}
