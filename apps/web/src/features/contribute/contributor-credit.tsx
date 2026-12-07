import { HandHeart } from "lucide-react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CONTRIBUTE_PATH, contributeStrings } from "./strings";

// Dòng ghi công nhỏ dưới câu hỏi / bài có `contributor:` trong frontmatter: "Đóng góp bởi Duy N. · Bạn cũng đóng góp được".
export function ContributorCredit({ locale, name, className }: { locale: Locale; name?: string; className?: string }) {
  if (!name) return null;
  const text = contributeStrings(locale);
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted-foreground", className)}>
      <HandHeart className="size-4 shrink-0" aria-hidden="true" />
      <span>
        {text.by} <span className="font-semibold text-foreground">{name}</span>
      </span>
      <span aria-hidden="true">·</span>
      <Link href={localePath(locale, CONTRIBUTE_PATH)} className="underline-offset-4 hover:text-foreground hover:underline">
        {text.joinToo}
      </Link>
    </p>
  );
}
