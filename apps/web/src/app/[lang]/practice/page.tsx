import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { CHALLENGE_SLUGS } from "@/features/challenge/challenge";
import { labAccess } from "@/features/labs/access";
import { getAllLabs } from "@/features/labs/server/labs";
import { PracticeHub } from "@/features/practice/practice-hub";
import { API_COUNTS, HUB_ROWS, type HubCounts } from "@/features/practice/practice-hub-model";
import { practiceHubStrings } from "@/features/practice/practice-hub-strings";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { getHubSpecimens } from "@/features/practice/server/hub-specimens";
import { orderedFlows } from "@/features/simulations/layout";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/practice">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = practiceHubStrings(lang);
  return pageMetadata({ locale: lang, path: "/practice/", title: text.title, description: text.lead, siteName: getStrings(lang).siteTitle });
}

const freeOf = (items: { access: string }[]) => ({ total: items.length, free: items.filter((item) => item.access === "free").length });

export default async function PracticePage({ params }: PageProps<"/[lang]/practice">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [java, labs, specimens] = await Promise.all([getPracticeSummaries(lang), getAllLabs(lang), getHubSpecimens(lang)]);
  const counts: HubCounts = {
    simulations: { total: orderedFlows.length, free: orderedFlows.length },
    sql: freeOf(getSqlExercises(lang)),
    java: freeOf(java),
    ...API_COUNTS,
    miniwallet: freeOf(labs.map((lab) => ({ access: labAccess(lab.slug) }))),
  };
  return (
    <PageBody>
      <PracticeHub locale={lang} rows={HUB_ROWS} counts={counts} specimens={specimens} challengeHref={localePath(lang, CHALLENGE_SLUGS[lang])} />
    </PageBody>
  );
}
