import { Coffee } from "lucide-react";
import { cn } from "@/lib/utils";
import { isDarkBrand, type TechLogo } from "../tech-logos";
import { CoverMotif, stageMotif } from "./cover-motif";

type Props = { logos: TechLogo[]; label: string; tone: number; stageId?: string; layout?: "stack" | "row"; className?: string };

// Ảnh bìa: nền nhạt theo màu chặng + lưới chấm, logo công nghệ giữ màu thương hiệu trong ô trắng nổi, kèm tên.
// "stack" (card dọc): logo trên, tên dưới. "row" (đầu bài, khung dẹt): logo và tên cùng hàng.
export function TechCover({ logos, label, tone, stageId, layout = "stack", className }: Props) {
  const color = `var(--c${tone})`;
  const [main, ...others] = logos;
  return (
    <div
      className={cn("relative flex items-center justify-center overflow-hidden", className)}
      style={{
        background: [
          `radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, ${color} 34%, transparent) 0%, transparent 60%)`,
          `radial-gradient(90% 80% at 100% 100%, color-mix(in srgb, ${color} 22%, #2563eb 8%) 0%, transparent 65%)`,
          `color-mix(in srgb, ${color} 9%, var(--card))`,
        ].join(", "),
      }}
      aria-hidden="true"
    >
      <CoverMotif motif={(stageId && stageMotif[stageId]) || "network"} color={color} />
      <div className={cn("relative flex items-center", layout === "stack" ? "flex-col gap-3 pt-6" : "gap-5")}>
        <div className="flex items-center">
          <LogoTile logo={main} size="lg" />
          {others.slice(0, 2).map((logo, index) => (
            <LogoTile key={logo.key} logo={logo} size="sm" className={cn("-ml-2", index === 0 ? "-rotate-6" : "rotate-6")} />
          ))}
        </div>
        <span className="text-xl font-bold tracking-tight text-foreground/85 sm:text-2xl">{label}</span>
      </div>
    </div>
  );
}

function LogoTile({ logo, size, className }: { logo: TechLogo; size: "lg" | "sm"; className?: string }) {
  const color = isDarkBrand(logo.hex) ? "var(--foreground)" : `#${logo.hex}`;
  return (
    <span title={logo.title} className={cn("flex items-center justify-center rounded-2xl bg-card shadow-card ring-1 ring-black/5 dark:ring-white/10", size === "lg" ? "relative z-10 size-16 sm:size-[72px]" : "size-12 sm:size-[52px]", className)}>
      {logo.path ? (
        <svg viewBox="0 0 24 24" className={size === "lg" ? "size-9 sm:size-10" : "size-7"} fill={color}>
          <path d={logo.path} />
        </svg>
      ) : (
        <Coffee className={size === "lg" ? "size-9 sm:size-10" : "size-7"} style={{ color }} strokeWidth={2.2} />
      )}
    </span>
  );
}
