import type { Locale } from "@/lib/i18n";
import { JoinButton } from "./join-button";
import { courseStrings } from "./strings";

// Khoá miễn phí, thay cho khung giá: chưa tham gia thì một nút tham gia (path = chương mở ra sau đó), đã tham gia thì báo đang mở cả khoá.
export function JoinPanel({ locale, slug, isJoined, path, hasTitle = true, variant }: { locale: Locale; slug: string; isJoined: boolean; path: string; hasTitle?: boolean; variant?: "default" | "outline" }) {
  const t = courseStrings(locale).join;
  return (
    <div>
      {hasTitle && <p className="text-title-sm text-foreground">{t.title}</p>}
      {isJoined ? (
        <p className="mt-2 text-ui text-foreground">{t.open}</p>
      ) : (
        <>
          {hasTitle && <p className="mt-2 text-ui text-pretty text-muted-foreground">{t.body}</p>}
          <JoinButton slug={slug} path={path} locale={locale} variant={variant} className="mt-4 w-full" />
        </>
      )}
    </div>
  );
}
