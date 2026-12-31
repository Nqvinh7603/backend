import type { Locale } from "@/lib/i18n";
import { JoinButton } from "./join-button";
import { courseStrings } from "./strings";

// Khoá miễn phí, thay cho khung giá: nút tham gia (path = chương mở ra sau đó). Đã tham gia thì trang không vẽ khung này.
export function JoinPanel({ locale, slug, path, hasTitle = true, variant }: { locale: Locale; slug: string; path: string; hasTitle?: boolean; variant?: "default" | "outline" }) {
  const t = courseStrings(locale).join;
  return (
    <div>
      {hasTitle && (
        <>
          <p className="text-subhead text-foreground">{t.title}</p>
          <p className="mt-1 text-ui text-pretty text-muted-foreground">{t.body}</p>
        </>
      )}
      <JoinButton slug={slug} path={path} locale={locale} variant={variant} className="mt-4 w-full" />
    </div>
  );
}
