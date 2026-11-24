import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { archCategories } from "@shared/data/architecture";
import { PageBody, PageHeader } from "@/components/page-header";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { orderedFlows } from "@/features/simulations/layout";
import { LegacyHashRedirect } from "@/features/simulations/simulator";
import { simulationStrings } from "@/features/simulations/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/architecture">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = simulationStrings(lang);
  return { title: text.title, description: text.body };
}

const PREVIEW_STEPS = 3;

// Mô phỏng: 12 luồng xếp từ dễ tới khó, mỗi dòng có ba bước đầu đánh số (trùng số trên sơ đồ khi mở luồng).
export default async function ArchitecturePage({ params }: PageProps<"/[lang]/architecture">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = simulationStrings(lang);

  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={text.title} lead={text.body} />
      <ol className="mt-8 border-t border-border">
        {orderedFlows.map((flow, index) => (
          <li key={flow.id} className="border-b border-border">
            <Link href={localePath(lang, `/architecture/${flow.id}/`)} className="group grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 py-5 transition-colors hover:bg-item-hover sm:grid-cols-[2.5rem_minmax(0,1fr)] sm:px-2">
              <span className="text-[15px] leading-7 font-semibold text-muted-foreground tabular-nums group-hover:text-primary">{String(index + 1).padStart(2, "0")}</span>
              <span className="min-w-0">
                <span className="block text-[17px] leading-7 font-semibold text-foreground group-hover:text-primary">{flow.title[lang]}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
                  <LevelMeter level={flow.level} label={text.level[flow.level]} />
                  <span>{archCategories[flow.category][lang]}</span>
                  <span className="tabular-nums">{text.stepCount(flow.steps.length)}</span>
                </span>
                <ol className="mt-3 grid gap-1.5">
                  {flow.steps.slice(0, PREVIEW_STEPS).map((step, number) => (
                    <li key={number} className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-baseline gap-x-2 text-[14px] leading-[22px] text-foreground/80">
                      <span className="flex size-5 items-center justify-center border border-border-strong text-[11px] font-semibold text-muted-foreground tabular-nums">{number + 1}</span>
                      <span className="min-w-0">{step.text[lang]}</span>
                    </li>
                  ))}
                  {flow.steps.length > PREVIEW_STEPS && <li className="pl-8 text-[13px] text-muted-foreground">{text.moreSteps(flow.steps.length - PREVIEW_STEPS)}</li>}
                </ol>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <LegacyHashRedirect locale={lang} />
    </PageBody>
  );
}
