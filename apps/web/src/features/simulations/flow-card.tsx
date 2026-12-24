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
    <Link href={localePath(locale, `/architecture/${flow.id}/`)} className="lift group flex h-full flex-col overflow-clip rounded-2xl border border-border bg-card">
      <span className="block border-b border-border bg-muted px-4 py-3">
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

const logoSymbolId = (key: string) => `thumb-logo-${key}`;

// Logo của các ảnh thu nhỏ vẽ một lần ở đây (<symbol>), mỗi thẻ chỉ <use> lại: một logo dài 2–5 KB đường vẽ, lặp ở hàng
// chục thẻ thì trang nặng thêm ~250 KB (HTML + RSC). Đặt một lần trên trang có FlowThumb.
export function ThumbLogoSprite({ flows }: { flows: readonly ArchFlow[] }) {
  const logos = new Map<string, string>();
  for (const flow of flows) {
    for (const node of thumbFlow(flow).nodes) {
      const glyph = nodeIcon(node);
      if ("logo" in glyph && glyph.logo.path) logos.set(glyph.logo.key, glyph.logo.path);
    }
  }
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      {[...logos].map(([key, path]) => (
        <symbol key={key} id={logoSymbolId(key)} viewBox="0 0 24 24">
          <path d={path} />
        </symbol>
      ))}
    </svg>
  );
}

// Cần ThumbLogoSprite trên cùng trang.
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
            <rect width={THUMB.node} height={THUMB.node} rx={THUMB.node * 0.22} className="fill-card stroke-border-strong dark:stroke-white/20" strokeWidth={1} />
            {"logo" in glyph ? (
              <use href={`#${logoSymbolId(glyph.logo.key)}`} x={inset} y={inset} width={icon} height={icon} fill={isDarkBrand(glyph.logo.hex) ? "var(--foreground)" : `#${glyph.logo.hex}`} />
            ) : (
              <glyph.Icon x={inset} y={inset} width={icon} height={icon} strokeWidth={2} className="text-foreground" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
