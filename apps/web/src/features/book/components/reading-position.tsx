"use client";

import { BookOpen } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

// Nhớ chương và vị trí đang đọc trong trình duyệt này (chỉ là tiện ích, mất thì đọc từ đầu).
const KEY = "book-reading";
type Saved = { chapter: string; y: number };

function load(): Saved | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return value && typeof value.chapter === "string" ? value : null;
  } catch {
    return null;
  }
}

// Trang chương: lưu vị trí khi cuộn; quay lại chương này (không kèm #mục) thì cuộn về đúng chỗ.
export function SaveReadingPosition({ chapter }: { chapter: string }) {
  useEffect(() => {
    const saved = load();
    if (!location.hash && saved?.chapter === chapter && saved.y > 0) requestAnimationFrame(() => scrollTo(0, saved.y));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ chapter, y: Math.round(scrollY) }));
      } catch {}
    };
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, 300);
    };
    save();
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      removeEventListener("scroll", onScroll);
    };
  }, [chapter]);
  return null;
}

// Nút đầu sách: "Bắt đầu đọc" lần đầu, "Đọc tiếp chương N" khi đã đọc dở.
export function ResumeButton({ start, resume }: { start: { href: string; label: string }; resume: Record<string, { href: string; label: string }> }) {
  const [target, setTarget] = useState(start);
  useEffect(() => {
    const saved = load();
    if (saved && resume[saved.chapter]) setTarget(resume[saved.chapter]);
  }, [resume]);
  return (
    <Button asChild className="h-10 rounded-xl px-4">
      <Link href={target.href}>
        <BookOpen className="size-4" />
        {target.label}
      </Link>
    </Button>
  );
}
