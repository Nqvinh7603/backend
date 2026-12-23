import { PageBody } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { Locale } from "@/lib/i18n";
import { courseStrings } from "./strings";

// Khung chờ cao ít nhất một màn: nội dung về sau không đẩy chân trang trong khung nhìn.
export function CourseSkeleton() {
  return (
    <PageBody>
      <div className="min-h-dvh" aria-busy="true">
        <Skeleton className="h-[26rem] w-full" />
        <Skeleton className="mt-10 h-64 w-full" />
      </div>
    </PageBody>
  );
}

export function CourseUnavailable({ locale }: { locale: Locale }) {
  const t = courseStrings(locale).unavailable;
  return (
    <PageBody className="max-w-[44rem]">
      <h1 className="text-title-sm text-foreground">{t.title}</h1>
      <p role="alert" className="mt-2 text-lead text-muted-foreground">
        {t.body}
      </p>
    </PageBody>
  );
}
