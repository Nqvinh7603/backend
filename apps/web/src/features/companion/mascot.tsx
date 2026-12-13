import type { Ref } from "react";
import { cn } from "@/lib/utils";

// Otto: rái cá của SteelReed (12/12/2026), vẽ tay bằng SVG phẳng trên lưới 64. Mặt rộng, tai tròn nhỏ, mõm sáng, ria mảnh;
// màu thép (xám xanh) trên nền tròn navy của thương hiệu, không gradient, không bóng. Một nét riêng: chỏm lông dựng hình
// cọng sậy trên đỉnh đầu (reed). Đọc rõ ở 40–64px; nền tối dùng navy sáng hơn một nấc như ô logo (.brand-mark).
// Biểu cảm: idle (nút nổi), happy (vui, lời chào), thinking (suy nghĩ, mẹo trong ngày), cheer (chúc mừng, đã gửi góp ý).
// live (nút nổi, 13/12/2026): chia nhóm để CSS (globals.css, .otto-*) thở, nháy mắt, giật tai, nghiêng đầu; mắt nhìn theo con
// trỏ qua biến --otto-px / --otto-py đặt trên <svg>. Không có live thì vẽ y như trước.
export type MascotMood = "idle" | "happy" | "thinking" | "cheer";

const FUR = "#c9d4e4";
const FUR_DARK = "#8fa1bc";
const MUZZLE = "#f4f7fb";
const INK = "#0f172a";

export function Mascot({ mood = "idle", className, title, live, ref }: { mood?: MascotMood; className?: string; title?: string; live?: boolean; ref?: Ref<SVGSVGElement> }) {
  return (
    <svg ref={ref} viewBox="0 0 64 64" className={cn("block", live && "otto-live", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      {title && <title>{title}</title>}
      <circle cx="32" cy="32" r="32" className="fill-[#1e40af] dark:fill-[#2563eb]" />
      <g className={live ? "otto-head" : undefined}>
      {/* Chỏm lông hình cọng sậy, vát như ngòi bút (cùng ý với logo Reed Bars). */}
      <path d="M31 15.5c-.6-3.4.6-6.4 3.6-8.5-.4 3 .2 5.6 1.6 8" fill={FUR_DARK} />
      {/* Tai */}
      <g className={live ? "otto-ear otto-ear-l" : undefined}>
        <circle cx="15.5" cy="24.5" r="5.5" fill={FUR} />
        <circle cx="15.5" cy="24.5" r="2.6" fill={FUR_DARK} />
      </g>
      <g className={live ? "otto-ear otto-ear-r" : undefined}>
        <circle cx="48.5" cy="24.5" r="5.5" fill={FUR} />
        <circle cx="48.5" cy="24.5" r="2.6" fill={FUR_DARK} />
      </g>
      {/* Đầu: rộng và hơi dẹt như rái cá */}
      <ellipse cx="32" cy="35" rx="21" ry="18.5" fill={FUR} />
      {/* Mõm */}
      <ellipse cx="32" cy="43" rx="12" ry="8.5" fill={MUZZLE} />
      {mood === "cheer" && (
        <>
          <ellipse cx="19.5" cy="41" rx="3" ry="2" fill="#f2a7a0" opacity="0.7" />
          <ellipse cx="44.5" cy="41" rx="3" ry="2" fill="#f2a7a0" opacity="0.7" />
        </>
      )}
      {live ? (
        <g className="otto-eyes">
          <g className="otto-lids">
            <Eyes mood={mood} />
          </g>
        </g>
      ) : (
        <Eyes mood={mood} />
      )}
      {/* Mũi */}
      <path d="M28.6 38.4c0-1.3 1.5-2 3.4-2s3.4.7 3.4 2c0 1.2-1.6 2.6-3.4 2.6s-3.4-1.4-3.4-2.6z" fill={INK} />
      <Mouth mood={mood} />
      {/* Ria */}
      <g stroke={FUR_DARK} strokeWidth="1.1" strokeLinecap="round" fill="none" className={live ? "otto-whiskers" : undefined}>
        <path d="M21.5 42.5h-6.5M21.8 45.4l-6 1.8" />
        <path d="M42.5 42.5h6.5M42.2 45.4l6 1.8" />
      </g>
      </g>
    </svg>
  );
}

function Eyes({ mood }: { mood: MascotMood }) {
  if (mood === "happy" || mood === "cheer") {
    return (
      <g stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none">
        <path d="M21.6 33.4q2.9-3.4 5.8 0" />
        <path d="M36.6 33.4q2.9-3.4 5.8 0" />
      </g>
    );
  }
  if (mood === "thinking") {
    return (
      <>
        <circle cx="25.4" cy="31.4" r="2.8" fill={INK} />
        <circle cx="40.4" cy="31.4" r="2.8" fill={INK} />
        <path d="M37 26.4l6-1.6" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      </>
    );
  }
  return (
    <>
      <circle cx="24.5" cy="32.5" r="2.9" fill={INK} />
      <circle cx="39.5" cy="32.5" r="2.9" fill={INK} />
      <circle cx="25.4" cy="31.6" r="0.9" fill="#ffffff" />
      <circle cx="40.4" cy="31.6" r="0.9" fill="#ffffff" />
    </>
  );
}

function Mouth({ mood }: { mood: MascotMood }) {
  if (mood === "cheer") return <path d="M28 43.6h8c0 3-1.8 5-4 5s-4-2-4-5z" fill={INK} />;
  if (mood === "thinking") return <path d="M30.5 45.2h4.5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />;
  return <path d="M32 41v1.8M28.6 43.6q1.7 1.8 3.4 0q1.7 1.8 3.4 0" stroke={INK} strokeWidth="1.5" strokeLinecap="round" fill="none" />;
}
