"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useFeatures } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { fetchEligibility } from "./api";
import { LevelHistory } from "./level-history";
import type { Eligibility } from "./scoring";
import { levelTestStrings } from "./strings";

// Khối "Cấp độ theo thời gian" ở trang Tiến độ (/me): biểu đồ cho Pro, một dòng mời cho Free; ẩn hẳn khi tính năng chưa mở
// cho phiên này hoặc chưa làm bài nào.
export function LevelHistoryCard({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale);
  const features = useFeatures();
  const isOn = Boolean(features?.levelTest);
  const [data, setData] = useState<Eligibility | null>(null);
  useEffect(() => {
    if (!isOn) return;
    let isCancelled = false;
    fetchEligibility()
      .then((value) => !isCancelled && setData(value))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [isOn]);
  if (!isOn || !data || data.history.length === 0) return null;
  return (
    <section aria-labelledby="lt-me-history" className="mt-8 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="lt-me-history" className="text-ui font-semibold text-foreground">
          {t.historyTitle}
        </h2>
        <Link href={localePath(locale, "/level-test/")} className="inline-flex items-center gap-1 text-meta font-semibold text-primary hover:underline">
          {t.title}
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <div className="mt-3">{data.tier === "pro" ? <LevelHistory locale={locale} points={data.history} /> : <p className="text-meta text-muted-foreground">{t.historyPro}</p>}</div>
    </section>
  );
}
