"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { isHiddenRoute } from "@/features/companion/companion";
import { stripLocale } from "@/features/shell/strip-locale";
import { prefersReducedMotion } from "@/lib/motion";
import { pieces, type Occasion, type Piece } from "@/lib/occasions";
import { REPLAY_EVENT, useToday } from "@/lib/use-occasion";
import { SantaSleigh } from "./santa-sleigh";
import { SeasonShape } from "./season-shapes";
import "./season.css";

const SEEN_KEY = "season-plays";
const MAX_AUTO_PLAYS = 3;

type Scene = { occasion: Occasion; pieces: Piece[]; run: number };

// Số lượt đã tự rơi trong phiên này. Lưu trữ bị chặn (chế độ riêng tư): coi như chưa rơi lượt nào.
function plays(): number {
  try {
    return Number(window.sessionStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
}

function countPlay() {
  try {
    window.sessionStorage.setItem(SEEN_KEY, String(plays() + 1));
  } catch {
    /* vẫn cho rơi */
  }
}

// Ngày lễ: vài chục mảnh (bông tuyết, cánh hoa, giấy màu, ngôi sao) rơi một lượt lúc trang tải xong rồi tự gỡ. Tự rơi tối đa 3
// lượt mỗi phiên (mỗi lần tải trang một lượt, chuyển trang trong app không rơi lại); bấm lời chào trên thanh đầu trang thì rơi
// lại. Không hiện ở thanh toán, bài kiểm tra, phỏng vấn thử và admin (cùng danh sách với Otto); tắt khi người dùng chọn giảm
// chuyển động; đứng yên khi tab bị ẩn.
export function SeasonFall() {
  const path = stripLocale(usePathname() ?? "/");
  const isHidden = isHiddenRoute(path);
  const { occasion } = useToday();
  const [scene, setScene] = useState<Scene | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const done = useRef(0);
  const hasPlayed = useRef(false);

  useEffect(() => {
    if (!occasion || isHidden || prefersReducedMotion()) return;
    const play = () => {
      done.current = 0;
      setScene((current) => ({ occasion, pieces: pieces(occasion, window.innerWidth < 640 ? 20 : 40), run: (current?.run ?? 0) + 1 }));
    };
    window.addEventListener(REPLAY_EVENT, play);
    let frame = 0;
    if (!hasPlayed.current && plays() < MAX_AUTO_PLAYS) {
      // Ghi lượt lúc cảnh thật sự hiện: effect chạy lại (StrictMode, đổi trang giữa chừng) không làm mất lượt.
      frame = window.requestAnimationFrame(() => {
        hasPlayed.current = true;
        countPlay();
        play();
      });
    }
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener(REPLAY_EVENT, play);
    };
  }, [occasion, isHidden]);

  useEffect(() => {
    if (!scene) return;
    const onVisibility = () => setIsPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [scene]);

  if (!scene || isHidden) return null;
  return (
    <div
      key={scene.run}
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
      {scene.occasion.flyby === "santa" && (
        <span className="season-flyby">
          <i>
            <SantaSleigh />
          </i>
        </span>
      )}
      {scene.pieces.map((piece, index) => (
        <span
          key={index}
          className="season-piece"
          style={{ "--left": `${piece.left}%`, "--size": `${piece.size}px`, "--fall": `${piece.fall}ms`, "--delay": `${piece.delay}ms`, "--sway": `${piece.sway}px`, "--spin": `${piece.spin}deg`, "--alpha": piece.alpha, "--color": piece.color } as CSSProperties}
        >
          <i>
            <SeasonShape shape={scene.occasion.shape} />
          </i>
        </span>
      ))}
    </div>
  );
}
