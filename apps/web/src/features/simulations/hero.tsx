import Link from "next/link";
import type { ArchFlow } from "@shared/data/architecture";
import { BackLink } from "@/components/back-link";
import { FlowDiagram } from "@/features/previews/flow-diagram";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { ResumeAction, HeroPacket, type HeroHop } from "./index-client";
import { edgeKey, flowDiagram, orderedFlows, placeFlow, toneOf, TONE_COLOR } from "./layout";
import { simulationStrings } from "./strings";
import "@/components/page-stage.css";
import "./simulations.css";

// Luồng chạy thử ở đầu trang: request đi client → service → Redis / DB, đúng sơ đồ và thứ tự bước của luồng cache-aside.
export const HERO_FLOW = "cache-aside";

// Đầu trang Mô phỏng: tên, một câu, một dòng số đếm từ dữ liệu, nút Bắt đầu / Tiếp tục; từ md có sơ đồ thật của một luồng
// với gói tin chạy theo các bước (chỉ mũi tên và màu, không chữ của bước). Sơ đồ là thẻ trắng
// bo góc bên phải.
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
  const steps = flows.reduce((sum, item) => sum + item.steps.length, 0);
  const groups = new Set(flows.map((item) => item.category)).size;

  return (
    <header className="ps-stage">
      <div className="ps-in" data-split>
        <div className="ps-lead">
          <BackLink href={localePath(locale, "/practice/")} label={getStrings(locale).web.menu.practice} />
          <h1 className="ps-title">{text.title}</h1>
          <p className="ps-text">{text.body}</p>
          <p className="mt-4 text-desc text-foreground tabular-nums">{text.summary(flows.length, steps, groups)}</p>
          <ResumeAction locale={locale} flows={flows.map((item) => ({ id: item.id, title: item.title[locale], total: item.steps.length }))} />
        </div>
        <figure className="ps-card m-0 hidden overflow-hidden md:block">
          <figcaption className="flex items-center justify-between gap-4 border-b border-border px-5 py-2.5">
            <span className="figure-label">{text.playing}</span>
            <Link href={localePath(locale, `/architecture/${flow.id}/`)} className="truncate text-meta font-medium text-muted-foreground hover:text-primary">
              {flow.title[locale]}
            </Link>
          </figcaption>
          <div className="mx-auto max-w-[30rem] px-5 py-4">
            <FlowDiagram diagram={flowDiagram(flow, locale)} label={flow.title[locale]} fit>
              <HeroPacket hops={hops} />
            </FlowDiagram>
          </div>
        </figure>
      </div>
    </header>
  );
}
