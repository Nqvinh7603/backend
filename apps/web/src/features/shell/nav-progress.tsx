"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV_GIVE_UP_MS, NAV_SHOW_DELAY_MS, NAV_START_EVENT } from "./nav-progress-state";

// Một lần chuyển trang: bắt đầu từ trang nào (pathname?query), đã qua thời gian chờ để hiện thanh chưa.
type Run = { from: string; isShown: boolean };

const BAR = "h-full w-full origin-left bg-primary";
const CLASS = {
  idle: `${BAR} scale-x-0 opacity-0`,
  loading: `${BAR} nav-progress-run`,
  done: `${BAR} scale-x-100 opacity-0 transition-[transform,opacity] duration-300 motion-reduce:transition-none`,
};

// Thanh mảnh 2px màu navy trên cùng màn hình khi chuyển trang: bấm link là thấy phản hồi ngay. Chạy chậm dần tới ~85% rồi
// chờ; trang mới vẽ (pathname / query đổi) thì chạy hết và mờ đi. Trang đã prefetch (xong trước 120 ms) thì không hiện.
// Giảm chuyển động: chỉ hiện / ẩn, không trượt. Đặt trong <Suspense> (useSearchParams), không ảnh hưởng HTML dựng sẵn.
export function NavProgress() {
  const key = `${usePathname()}?${useSearchParams().toString()}`;
  const keyRef = useRef(key);
  const [run, setRun] = useState<Run | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    keyRef.current = key;
  }, [key]);

  useEffect(() => {
    const clear = () => {
      for (const id of timers.current) window.clearTimeout(id);
      timers.current = [];
    };
    const onStart = () => {
      clear();
      const from = keyRef.current;
      setRun({ from, isShown: false });
      timers.current.push(
        window.setTimeout(() => setRun((current) => (current?.from === from ? { from, isShown: true } : current)), NAV_SHOW_DELAY_MS),
        window.setTimeout(() => setRun((current) => (current?.from === from ? null : current)), NAV_GIVE_UP_MS),
      );
    };
    window.addEventListener(NAV_START_EVENT, onStart);
    return () => {
      window.removeEventListener(NAV_START_EVENT, onStart);
      clear();
    };
  }, []);

  const phase = !run?.isShown ? "idle" : run.from === key ? "loading" : "done";
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5">
      <div className={CLASS[phase]} />
    </div>
  );
}
