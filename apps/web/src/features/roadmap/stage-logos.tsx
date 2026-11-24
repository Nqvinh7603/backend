import { Coffee } from "lucide-react";
import { isDarkBrand, stageCoverLogos } from "@/features/posts/tech-logos";
import { cn } from "@/lib/utils";

// Dãy logo công nghệ của một chặng, giữ màu thương hiệu.
export function StageLogos({ stageId, className }: { stageId: string; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {stageCoverLogos(stageId).map((logo) => {
        const color = isDarkBrand(logo.hex) ? "var(--foreground)" : `#${logo.hex}`;
        return (
          <li key={logo.key} className="flex h-9 items-center gap-2 rounded-xl bg-card pr-3 pl-2 text-sm font-medium text-foreground shadow-card ring-1 ring-black/3 dark:ring-white/10">
            {logo.path ? (
              <svg viewBox="0 0 24 24" className="size-5" fill={color} aria-hidden="true">
                <path d={logo.path} />
              </svg>
            ) : (
              <Coffee className="size-5" style={{ color }} aria-hidden="true" />
            )}
            {logo.title}
          </li>
        );
      })}
    </ul>
  );
}
