import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import type { QuestionCard } from "./deck";
import { interviewStrings } from "./strings";

// Bộ lọc có câu nhưng người này chưa mở được câu nào (Lướt nhanh, Trắc nghiệm). Câu chỉ có ở Pro Max không tính vào số câu Pro mở;
// chỉ còn câu Pro Max thì mời đúng gói đó.
export function LockedFilter({ locale, locked }: { locale: Locale; locked: readonly QuestionCard[] }) {
  const text = interviewStrings(locale).lockedFilter;
  const proCount = locked.filter((card) => !card.max).length;
  const isMaxOnly = proCount === 0;
  return (
    <section aria-labelledby="locked-filter-title" className="mt-8 rounded-2xl border border-border bg-card p-6">
      <h2 id="locked-filter-title" className="text-subhead text-balance text-foreground">
        {isMaxOnly ? text.maxTitle(locked.length) : text.title(proCount)}
      </h2>
      <p className="mt-1.5 text-ui text-muted-foreground">{text.body}</p>
      <Button asChild className="mt-5">
        <Link href={`${localePath(locale, "/pro/")}${isMaxOnly ? "#pro-max" : ""}`} prefetch={false}>
          {isMaxOnly ? text.maxAction : text.action}
        </Link>
      </Button>
    </section>
  );
}
