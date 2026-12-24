import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { archCategories } from "@shared/data/architecture";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { getPosts } from "@/features/posts/server/content";
import { orderedFlows } from "@/features/simulations/layout";
import { Simulator } from "@/features/simulations/simulator";
import { simulationStrings } from "@/features/simulations/strings";
import { isLocale, localePath } from "@/lib/i18n";

export function generateStaticParams() {
  return orderedFlows.map((flow) => ({ flow: flow.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/architecture/[flow]">): Promise<Metadata> {
  const { lang, flow: id } = await params;
  if (!isLocale(lang)) return {};
  const flow = orderedFlows.find((item) => item.id === id);
  return flow ? { title: flow.title[lang], description: flow.takeaway[lang] } : {};
}

// Một luồng mô phỏng: tên, cấp độ, rồi bộ mô phỏng chạy từng bước; cuối trang sang luồng khó hơn kế tiếp.
export default async function FlowPage({ params }: PageProps<"/[lang]/architecture/[flow]">) {
  const { lang, flow: id } = await params;
  if (!isLocale(lang)) notFound();
  const index = orderedFlows.findIndex((item) => item.id === id);
  if (index === -1) notFound();
  const flow = orderedFlows[index];
  const next = orderedFlows[index + 1];
  const text = simulationStrings(lang);
  const postTitle = (await getPosts(lang)).find((post) => post.slug === flow.post)?.title;

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto max-w-[1180px]">
        <Link href={localePath(lang, "/architecture/")} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {text.all}
        </Link>
        <h1 className="mt-4 text-title-sm sm:text-title text-balance text-foreground">{flow.title[lang]}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-ui text-muted-foreground">
          <span className="tabular-nums">{text.flowOf(index + 1, orderedFlows.length)}</span>
          <LevelMeter level={flow.level} label={text.level[flow.level]} className="text-ui" />
          <span>{archCategories[flow.category][lang]}</span>
        </p>
        <Simulator locale={lang} flowId={flow.id} postTitle={postTitle} />
        {next && (
          <Link href={localePath(lang, `/architecture/${next.id}/`)} className="group mt-6 block rounded-2xl border border-border bg-card px-5 py-4 transition-colors hover:bg-item-hover">
            <span className="block text-item text-foreground wrap-anywhere group-hover:text-primary">{next.title[lang]}</span>
            <span className="mt-0.5 block text-meta text-muted-foreground">{text.nextFlow}</span>
          </Link>
        )}
      </div>
    </div>
  );
}
