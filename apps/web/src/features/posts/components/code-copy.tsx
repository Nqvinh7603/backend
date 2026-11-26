"use client";

import { useEffect } from "react";

// Code chép từ đáp án câu pro (vùng [data-protected-answer], xem features/pro/protected-answer.tsx) kèm một dòng nguồn
// ghi email người chép, theo cú pháp chú thích của ngôn ngữ khối code. Bài viết, câu free: chép nguyên văn.
const HASH_COMMENT = new Set(["bash", "sh", "shell", "zsh", "yaml", "yml", "python", "py", "properties", "dockerfile", "toml", "ini", "conf", "nginx", "ruby", "r"]);
const DASH_COMMENT = new Set(["sql", "plsql", "pgsql", "postgres", "lua", "haskell"]);
export function withSourceLine(code: string, language: string, viewer: string) {
  const lang = language.toLowerCase();
  const prefix = HASH_COMMENT.has(lang) ? "#" : DASH_COMMENT.has(lang) ? "--" : "//";
  return `${prefix} SteelReed · ${viewer}\n${code}`;
}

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
        const viewer = button.closest("[data-protected-answer]")?.getAttribute("data-viewer");
        const language = button.closest("figure")?.querySelector("pre")?.getAttribute("data-language") ?? "";
        const text = code.textContent ?? "";
        await navigator.clipboard.writeText(viewer ? withSourceLine(text, language, viewer) : text);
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
