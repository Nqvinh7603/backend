import { Coffee } from "lucide-react";
import { cn } from "@/lib/utils";
import { isDarkBrand, type TechLogo } from "../tech-logos";

type Props = { logos: TechLogo[]; label: string; tone: number; layout?: "stack" | "row"; className?: string };

// Ảnh bìa: nền nhạt theo màu chặng + lưới chấm, logo công nghệ giữ màu thương hiệu trong ô trắng nổi, kèm tên.
// "stack" (card dọc): logo trên, tên dưới. "row" (đầu bài, khung dẹt): logo và tên cùng hàng.
export function TechCover({ logos, label, tone, layout = "stack", className }: Props) {
  const color = `var(--c${tone})`;
  const [main, ...others] = logos;
  return (
    <div
      className={cn("relative flex items-center justify-center overflow-hidden", className)}
      style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${color} 16%, var(--card)) 0%, color-mix(in srgb, ${color} 6%, var(--card)) 100%)` }}
      aria-hidden="true"
    >
      <div className="absolute inset-0 opacity-40" style={{ backgroundImage: `radial-gradient(color-mix(in srgb, ${color} 35%, transparent) 1px, transparent 1px)`, backgroundSize: "16px 16px" }} />
      <div className="absolute -top-12 -right-12 size-44 rounded-full opacity-30 blur-3xl" style={{ background: color }} />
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
