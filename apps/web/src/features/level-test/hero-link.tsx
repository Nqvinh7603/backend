"use client";

import { ArrowRight, Gauge } from "lucide-react";
import Link from "next/link";
import { useFeatures } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { levelTestStrings } from "./strings";

// Lối vào Kiểm tra trình độ ở hero trang chủ: chỉ hiện khi phiên (hay cờ chung cho khách) mở tính năng, nên chưa ra mắt thì
// không ai ngoài chủ site / quản trị thấy.
export function LevelTestHeroLink({ locale }: { locale: Locale }) {
  const features = useFeatures();
  if (!features?.levelTest) return null;
  return (
    <Link href={localePath(locale, "/level-test/")} className="mt-5 inline-flex items-center gap-2 text-ui font-semibold text-primary hover:underline">
      <Gauge className="size-4" aria-hidden />
      {levelTestStrings(locale).heroLink}
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}
