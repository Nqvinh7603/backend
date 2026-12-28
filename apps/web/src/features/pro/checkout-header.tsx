"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import type { Locale } from "@/lib/i18n";
import { courseCopy } from "./course-offer";
import { proStrings } from "./strings";

// Đầu trang /me/pro. Đến để mua khoá học (?plan=COURSE_…) thì không ghi "Mở khoá Pro".
export function CheckoutHeader({ locale }: { locale: Locale }) {
  const text = proStrings(locale).checkout;
  return (
    <Suspense fallback={<PageHeader title={text.title} lead={text.lead} />}>
      <Header locale={locale} />
    </Suspense>
  );
}

function Header({ locale }: { locale: Locale }) {
  const isCourse = useSearchParams().get("plan")?.startsWith("COURSE_");
  const pro = proStrings(locale).checkout;
  if (!isCourse) return <PageHeader title={pro.title} lead={pro.lead} />;
  const course = courseCopy(locale);
  // HTML dựng sẵn là câu của Pro, dài hơn câu của khoá học một dòng: giữ đúng chiều cao đó để phần dưới không nhảy lên.
  return (
    <div className="grid *:col-start-1 *:row-start-1">
      <div aria-hidden="true" className="invisible max-w-3xl">
        <p className="text-title-sm text-balance sm:text-title">{pro.title}</p>
        <p className="mt-3 text-lead">{pro.lead}</p>
      </div>
      <PageHeader title={course.title} lead={course.lead} />
    </div>
  );
}
