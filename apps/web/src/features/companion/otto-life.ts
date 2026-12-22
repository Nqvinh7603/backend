"use client";

import { type RefObject, useEffect } from "react";
import { between } from "./companion";

// Otto "sống" (13/12/2026): nháy mắt mỗi 4–7 s, cứ 12–20 s giật tai / nghiêng đầu / rung ria, mắt nhìn theo con trỏ (≤ 2 đơn vị
// SVG, chỉ máy có chuột, gộp theo khung hình bằng rAF). Chỉ đặt data-* trên <svg> và transform trên nhóm mắt (không render lại React); CSS
// .otto-* trong globals.css vẽ chuyển động bằng transform. Tab ẩn: dừng hẹn giờ và tạm dừng hoạt ảnh (data-paused).
// prefers-reduced-motion: không làm gì cả (CSS cũng tắt hoạt ảnh). Math.random chỉ gọi trong effect.
// Mắt: ghi transform thẳng lên nhóm mắt và chỉ khi đổi từ 0,1 đơn vị. Trước đây đặt biến CSS trên <svg>: biến kế thừa nên mỗi lần
// di chuột trình duyệt tính lại kiểu của cả con vật, WebKit tốn gấp ~14 lần Chromium (0,85 ms so với 0,06 ms một lần, đo 22/12/2026).
const TWITCHES = ["ear", "tilt", "whisker"] as const;

// Mắt lệch bao nhiêu khi con trỏ cách tâm (dx, dy) px: xa hơn 240px là nhìn hết cỡ (2 đơn vị SVG), gần thì nhìn ít lại.
export function gaze(dx: number, dy: number): string {
  const distance = Math.hypot(dx, dy) || 1;
  const reach = (2 * Math.min(1, distance / 240)) / distance;
  return `translate(${(dx * reach).toFixed(1)}px, ${(dy * reach).toFixed(1)}px)`;
}

export function useOttoLife(svg: RefObject<SVGSVGElement | null>) {
  useEffect(() => {
    const el = svg.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const blink = () => {
      if (!document.hidden) {
        el.setAttribute("data-blink", "");
        later(() => el.removeAttribute("data-blink"), 150);
      }
      later(blink, between(4000, 7000, Math.random()));
    };
    const twitch = () => {
      if (!document.hidden) {
        el.setAttribute("data-twitch", TWITCHES[Math.floor(Math.random() * TWITCHES.length)]);
        later(() => el.removeAttribute("data-twitch"), 900);
      }
      later(twitch, between(12_000, 20_000, Math.random()));
    };
    later(blink, between(2000, 5000, Math.random()));
    later(twitch, between(12_000, 20_000, Math.random()));

    const onVisibility = () => {
      if (document.hidden) el.setAttribute("data-paused", "");
      else el.removeAttribute("data-paused");
    };
    document.addEventListener("visibilitychange", onVisibility);
    onVisibility();

    const eyes = el.querySelector<SVGGElement>(".otto-eyes");
    let current = "";
    let frame = 0;
    let x = 0;
    let y = 0;
    const look = () => {
      frame = 0;
      if (!eyes) return;
      const box = el.getBoundingClientRect();
      const dx = x - (box.left + box.width / 2);
      const dy = y - (box.top + box.height / 2);
      const next = gaze(dx, dy);
      if (next === current) return;
      current = next;
      eyes.style.transform = next;
    };
    const onPointer = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!frame && !document.hidden) frame = window.requestAnimationFrame(look);
    };
    const hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (hasMouse && eyes) window.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [svg]);
}
