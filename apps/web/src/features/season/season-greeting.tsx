"use client";

import { prefersReducedMotion } from "@/lib/motion";
import { REPLAY_EVENT, useToday } from "@/lib/use-occasion";
import { SantaHatMark } from "./santa-sleigh";
import { SeasonShape } from "./season-shapes";
import "./season.css";

const COPY = {
  vi: { toTet: (days: number) => `Còn ${days} ngày nữa là Tết`, replay: "Xem lại hiệu ứng" },
  en: { toTet: (days: number) => `${days} ${days === 1 ? "day" : "days"} to Tết`, replay: "Play the effect again" },
} as const;

// Lời chào dịp lễ trên thanh đầu trang (từ 1200px): "Giáng sinh an lành", "Năm mới an khang"… Bấm vào thì lượt rơi chạy lại.
// 30 ngày trước Tết, khi không trùng dịp nào: dòng đếm ngược. Hiện sau khi trình duyệt biết ngày, trong khoảng trống giữa ô tìm
// kiếm và cụm nút bên phải, nên không đẩy gì.
export function SeasonGreeting({ locale }: { locale: "vi" | "en" }) {
  const { occasion, daysToTet } = useToday();
  const t = COPY[locale];
  if (occasion) {
    return (
      <button
        type="button"
        title={t.replay}
        onClick={() => !prefersReducedMotion() && window.dispatchEvent(new Event(REPLAY_EVENT))}
        className="season-greeting ml-2 hidden min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-ui text-foreground outline-none hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/60 min-[1200px]:flex"
        data-occasion={occasion.code}
      >
        {occasion.flyby === "santa" ? (
          <span className="season-mark size-5 shrink-0">
            <SantaHatMark className="size-5" />
          </span>
        ) : (
          <span className="season-mark size-4 shrink-0" style={{ color: occasion.colors[0] }}>
            <SeasonShape shape={occasion.shape} className="size-4" />
          </span>
        )}
        <span className="truncate">{occasion.greeting[locale]}</span>
      </button>
    );
  }
  if (daysToTet !== null) {
    return (
      <p className="season-greeting ml-2 hidden min-w-0 items-center gap-2 px-2 text-ui text-muted-foreground min-[1200px]:flex" data-occasion="tet-countdown">
        <span className="size-4 shrink-0 text-[#f2c230]">
          <SeasonShape shape="petal" className="size-4" />
        </span>
        <span className="truncate tabular-nums">{t.toTet(daysToTet)}</span>
      </p>
    );
  }
  return null;
}
