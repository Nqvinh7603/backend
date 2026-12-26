import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { courseStrings } from "./strings";

// Khoá miễn phí, thay cho khung giá: khách thì mời đăng nhập rồi quay lại đúng trang này, đã đăng nhập thì báo đang mở cả khoá.
export function JoinPanel({ locale, isOpen, path, hasTitle = true }: { locale: Locale; isOpen: boolean; path: string; hasTitle?: boolean }) {
  const t = courseStrings(locale).join;
  return (
    <div>
      {hasTitle && <p className="text-title-sm text-foreground">{t.title}</p>}
      {isOpen ? (
        <p className="mt-2 text-ui text-foreground">{t.open}</p>
      ) : (
        <>
          {hasTitle && <p className="mt-2 text-ui text-pretty text-muted-foreground">{t.body}</p>}
          <Button asChild size="lg" className="mt-4 w-full">
            <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, path))}`} prefetch={false}>
              {t.action}
            </Link>
          </Button>
        </>
      )}
    </div>
  );
}
