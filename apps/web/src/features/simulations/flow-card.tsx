import Link from "next/link";
import type { ArchFlow } from "@shared/data/architecture";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { isDarkBrand } from "@/features/posts/tech-logos";
import { localePath, type Locale } from "@/lib/i18n";
import { FlowProgressMark } from "./index-client";
import { THUMB, THUMB_H, THUMB_W, thumbFlow } from "./layout";
import { nodeIcon } from "./node-icons";
import { simulationStrings } from "./strings";

// Thẻ một luồng ở trang Mô phỏng: ảnh thu nhỏ của chính sơ đồ luồng đó (khối có logo, mũi tên, nét đứt = bất đồng bộ),
// tên, một dòng "luồng này dạy gì", cấp độ, số bước và trạng thái của thành viên. Dựng ở server: chữ các bước không vào
// trang (khách xem được trang này).
export function FlowCard({ flow, locale }: { flow: ArchFlow; locale: Locale }) {
  const text = simulationStrings(locale);
  return (
    <Link href={localePath(locale, `/architecture/${flow.id}/`)} className="group flex h-full flex-col border border-border bg-card transition-colors hover:border-border-strong">
      <span className="block border-b border-border bg-background px-4 py-4">
        <FlowThumb flow={flow} />
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className="line-clamp-2 text-item text-foreground group-hover:text-primary">{flow.title[locale]}</span>
        <span className="mt-1.5 line-clamp-2 text-desc text-muted-foreground">{flow.teaches[locale]}</span>
        <span className="min-h-4 flex-1" aria-hidden="true" />
        <span className="flex items-center gap-4 border-t border-border pt-3 text-meta font-medium text-muted-foreground">
          <LevelMeter level={flow.level} label={text.level[flow.level]} />
          <span className="tabular-nums">{text.stepCount(flow.steps.length)}</span>
          <FlowProgressMark id={flow.id} total={flow.steps.length} locale={locale} />
        </span>
      </span>
    </Link>
  );
}

export function FlowThumb({ flow }: { flow: ArchFlow }) {
  const { nodes, edges } = thumbFlow(flow);
  const icon = THUMB.node * 0.58;
  const inset = (THUMB.node - icon) / 2;
  return (
    <svg viewBox={`0 0 ${THUMB_W} ${THUMB_H}`} className="mx-auto block h-32 w-full max-w-[22rem]" aria-hidden="true">
      <defs>
        <marker id={`thumb-arrow-${flow.id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" className="fill-muted-foreground/70" />
        </marker>
      </defs>
      {edges.map((edge) => (
        <line key={edge.key} x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} className="stroke-muted-foreground/45" strokeWidth={1.25} strokeDasharray={edge.isAsync ? "4 3" : undefined} markerEnd={`url(#thumb-arrow-${flow.id})`} />
      ))}
      {nodes.map((node) => {
        const glyph = nodeIcon(node);
        return (
          <g key={node.id} transform={`translate(${node.x - THUMB.node / 2} ${node.y - THUMB.node / 2})`}>
            <rect width={THUMB.node} height={THUMB.node} className="fill-card stroke-border-strong dark:stroke-white/20" strokeWidth={1} />
            {"logo" in glyph ? (
              <svg x={inset} y={inset} width={icon} height={icon} viewBox="0 0 24 24">
                <path d={glyph.logo.path} fill={isDarkBrand(glyph.logo.hex) ? "var(--foreground)" : `#${glyph.logo.hex}`} />
              </svg>
            ) : (
              <glyph.Icon x={inset} y={inset} width={icon} height={icon} strokeWidth={2} className="text-foreground" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
