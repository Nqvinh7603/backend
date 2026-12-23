import type { ReactNode } from "react";
import { isDarkBrand } from "@/features/posts/tech-logos";
import { LABEL_Y, MIN_SCALE, NODE, SIM_TEXT, SUB_Y } from "@/features/simulations/layout";
import { nodeIcon } from "@/features/simulations/node-icons";
import type { FlowPreview } from "./server/data";

// Sơ đồ tĩnh của một luồng cho bản xem trước: các khối và mũi tên, không số bước, không gói tin chạy (dựng ở server,
// không tải bộ mô phỏng phía trình duyệt, nên không có dữ liệu các bước sau trong JS).
// `fit`: co theo khung, không cuộn ngang (sơ đồ ở đầu trang Mô phỏng, chỉ hiện từ md); `children`: lớp vẽ đè lên sơ đồ.
export function FlowDiagram({ diagram, label, fit, children }: { diagram: FlowPreview["diagram"]; label: string; fit?: boolean; children?: ReactNode }) {
  return (
    <div className={fit ? undefined : "overflow-x-auto bg-background"}>
      <svg viewBox={`0 0 ${diagram.width} ${diagram.height}`} className="mx-auto block w-full" style={fit ? undefined : { minWidth: Math.ceil(diagram.width * MIN_SCALE), maxWidth: Math.round(diagram.width * 1.25) }} role="img" aria-label={label}>
        <defs>
          <marker id="preview-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" className="fill-border-strong dark:fill-muted-foreground/50" />
          </marker>
        </defs>
        {diagram.edges.map((edge) => (
          <line key={edge.key} x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} className="stroke-border-strong dark:stroke-muted-foreground/40" strokeWidth={1.5} strokeDasharray={edge.isAsync ? "6 5" : undefined} markerEnd="url(#preview-arrow)" />
        ))}
        {diagram.nodes.map((node) => {
          const icon = nodeIcon({ id: node.id, label: { vi: node.label, en: node.labelEn }, sub: node.sub, col: 0, row: 0 });
          return (
            <g key={node.id} transform={`translate(${node.x - NODE / 2} ${node.y - NODE / 2})`}>
              <rect width={NODE} height={NODE} rx={12} className="fill-card stroke-border-strong dark:stroke-white/15" strokeWidth={1.25} />
              {"logo" in icon ? (
                <svg x="14" y="14" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                  <path d={icon.logo.path} fill={isDarkBrand(icon.logo.hex) ? "var(--foreground)" : `#${icon.logo.hex}`} />
                </svg>
              ) : (
                <icon.Icon x={14} y={14} width={24} height={24} strokeWidth={1.75} className="text-foreground" aria-hidden="true" />
              )}
              <text x={NODE / 2} y={LABEL_Y} textAnchor="middle" fontSize={SIM_TEXT} className="fill-foreground font-semibold">
                {node.label}
              </text>
              {node.sub && (
                <text x={NODE / 2} y={SUB_Y} textAnchor="middle" fontSize={SIM_TEXT} className="fill-muted-foreground font-medium">
                  {node.sub}
                </text>
              )}
            </g>
          );
        })}
        {children}
      </svg>
    </div>
  );
}
