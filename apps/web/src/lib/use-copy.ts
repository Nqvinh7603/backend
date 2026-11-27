"use client";

import { useEffect, useRef, useState } from "react";

// Chép chữ vào clipboard; không có quyền (http, trình duyệt cũ, iframe) thì chép qua ô nhập tạm. Trả true nếu chép được.
export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const isCopied = document.execCommand("copy");
    field.remove();
    return isCopied;
  }
}

// Nút chép (polish-checklist.md, mục 7): bấm xong hiện "Đã chép" 2 giây rồi trở lại; bấm lại thì tính lại từ đầu.
export function useCopy(resetMs = 2000) {
  const [isCopied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy(value: string) {
    const isOk = await copyText(value);
    window.clearTimeout(timer.current);
    setCopied(isOk);
    if (isOk) timer.current = window.setTimeout(() => setCopied(false), resetMs);
    return isOk;
  }
  return { isCopied, copy };
}
