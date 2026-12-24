import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { JD_PATH, jdPitch } from "./pitch";

// Một dòng dẫn sang /jd/ cho trang đã có nhiều việc (Phỏng vấn, Lộ trình ôn).
export function JdRow({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <Link href={localePath(locale, JD_PATH)} className={cn("group flex min-h-14 items-center gap-4 rounded-2xl border border-border bg-muted px-5 py-3 text-lead font-semibold text-primary", className)}>
      <span className="min-w-0 underline-offset-4 group-hover:underline">{jdPitch(locale).row}</span>
      <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
    </Link>
  );
}
