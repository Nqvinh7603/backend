"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { isHiddenRoute } from "@/features/companion/companion";
import { stripLocale } from "@/features/shell/strip-locale";
import { prefersReducedMotion } from "@/lib/motion";
import { occasionOn, pieces, vnDate, type Occasion, type Piece } from "./occasions";
import "./season.css";

const SEEN_KEY = "season-seen";

type Scene = { occasion: Occasion; pieces: Piece[] };

// Đã xem trong phiên này chưa. Lưu trữ bị chặn (chế độ riêng tư): coi như chưa xem, mỗi lần tải trang rơi một lần.
function hasSeen(code: string): boolean {
  try {
    return window.sessionStorage.getItem(SEEN_KEY) === code;
  } catch {
    return false;
  }
}

function markSeen(code: string) {
  try {
    window.sessionStorage.setItem(SEEN_KEY, code);
  } catch {
    /* vẫn cho rơi */
  }
}

// Ngày lễ: vài chục mảnh (tuyết, cánh hoa, giấy màu, ngôi sao) rơi một lượt lúc vào trang rồi tự gỡ. Một lần mỗi phiên; không
// hiện ở thanh toán, bài kiểm tra, phỏng vấn thử và admin (cùng danh sách với Otto); tắt khi người dùng chọn giảm chuyển động;
// đứng yên khi tab bị ẩn.
export function SeasonFall() {
  const path = stripLocale(usePathname() ?? "/");
  const isHidden = isHiddenRoute(path);
  const [scene, setScene] = useState<Scene | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const done = useRef(0);

  useEffect(() => {
    if (isHidden || prefersReducedMotion()) return;
    const occasion = occasionOn(vnDate(new Date()));
    if (!occasion || hasSeen(occasion.code)) return;
    const count = window.innerWidth < 640 ? 14 : 26;
    // Ghi "đã xem" lúc cảnh thật sự hiện: effect chạy lại (StrictMode, đổi trang giữa chừng) không làm mất lượt.
    const frame = window.requestAnimationFrame(() => {
      markSeen(occasion.code);
      done.current = 0;
      setScene({ occasion, pieces: pieces(occasion, count) });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isHidden]);

  useEffect(() => {
    if (!scene) return;
    const onVisibility = () => setIsPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [scene]);

  if (!scene || isHidden) return null;
  return (
    <div
      className="season-fall"
      data-shape={scene.occasion.shape}
      data-occasion={scene.occasion.code}
      data-paused={isPaused}
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.animationName !== "season-drop") return;
        done.current += 1;
        if (done.current >= scene.pieces.length) setScene(null);
      }}
    >
      {scene.pieces.map((piece, index) => (
        <span
          key={index}
          className="season-piece"
          style={{ "--left": `${piece.left}%`, "--size": `${piece.size}px`, "--fall": `${piece.fall}ms`, "--delay": `${piece.delay}ms`, "--sway": `${piece.sway}px`, "--spin": `${piece.spin}deg`, "--color": piece.color } as CSSProperties}
        >
          <i />
        </span>
      ))}
    </div>
  );
}
