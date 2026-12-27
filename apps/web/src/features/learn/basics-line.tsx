import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { learnStrings } from "./strings";

// Đầu bài viết đào sâu: cần biết gì trước, một link về đúng bài học hoặc chặng của lộ trình.
export function BasicsLine({ locale, basics, className }: { locale: Locale; basics: { title: string; href: string; isStage: boolean } | null; className?: string }) {
  if (!basics) return null;
  const text = learnStrings(locale).basics;
  return (
    <p className={cn("text-ui text-pretty text-muted-foreground", className)}>
      {basics.isStage ? text.stage : text.lesson}{" "}
      <Link href={basics.href} className="font-medium text-primary underline-offset-4 hover:underline">
        {basics.title}
      </Link>
    </p>
  );
}
