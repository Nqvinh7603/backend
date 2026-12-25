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
  const text = isCourse ? courseCopy(locale) : proStrings(locale).checkout;
  return <PageHeader title={text.title} lead={text.lead} />;
}
