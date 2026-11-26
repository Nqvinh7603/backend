"use client";

import { useEffect } from "react";

// Nút Chép của mọi khối code (thanh trên do server/code-window.ts dựng): một bộ nghe chung cho cả trang,
// nên khối code trong khối gập, trong đáp án câu phỏng vấn tải sau cũng chép được. Chép xong hiện "Đã chép" 2 giây.
export function CodeCopy({ label, labelId }: { label: string; labelId: string }) {
  useEffect(() => {
    const timers = new WeakMap<Element, number>();
    const onClick = async (event: MouseEvent) => {
      const button = (event.target as Element | null)?.closest?.("[data-code-copy]");
      if (!button) return;
      const code = button.closest("figure")?.querySelector("pre code, pre");
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code.textContent ?? "");
      } catch {
        return;
      }
      button.classList.add("is-copied");
      window.clearTimeout(timers.get(button));
      timers.set(button, window.setTimeout(() => button.classList.remove("is-copied"), 2000));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return (
    <span id={labelId} hidden>
      {label}
    </span>
  );
}
