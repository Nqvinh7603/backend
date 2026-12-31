import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageBody, PageHeader } from "@/components/page-header";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { CHALLENGE_SLUGS, challengePath } from "./challenge";
import { ChallengePage } from "./challenge-page";
import { challengeStrings } from "./strings";

// Trang thử thách dùng chung cho hai route (app/[lang]/thu-thach cho vi, app/[lang]/challenge cho en): mỗi ngôn ngữ một
// slug, nên hreflang ghép tay thay vì pageAlternates (giả định cùng path).
export function challengeMetadata(locale: Locale): Metadata {
  const text = challengeStrings(locale);
  const base = pageMetadata({ locale, path: CHALLENGE_SLUGS[locale], title: text.title, description: text.description, siteName: getStrings(locale).siteTitle });
  const vi = absoluteUrl(challengePath("vi"));
  return { ...base, alternates: { canonical: absoluteUrl(challengePath(locale)), languages: { vi, en: absoluteUrl(challengePath("en")), "x-default": vi } } };
}

export function ChallengeRoute({ locale }: { locale: Locale }) {
  const text = challengeStrings(locale);
  return (
    <PageBody className="max-w-[52rem]">
      <BackLink href={localePath(locale, "/practice/")} label={getStrings(locale).web.menu.practice} />
      <PageHeader title={text.title} lead={text.lead} />
      <ChallengePage locale={locale} />
    </PageBody>
  );
}
