import { ArrowLeft, ArrowRight } from "lucide-react";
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
        <Link href={localePath(lang, "/architecture/")} className="inline-flex h-8 items-center gap-1.5 text-[14px] font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {text.all}
        </Link>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-muted-foreground">
          <span className="tabular-nums">{text.flowOf(index + 1, orderedFlows.length)}</span>
          <LevelMeter level={flow.level} label={text.level[flow.level]} className="text-[14px]" />
          <span>{archCategories[flow.category][lang]}</span>
        </p>
        <h1 className="mt-1 text-[28px] leading-9 font-black tracking-[-0.02em] sm:text-title sm:leading-10 text-balance text-foreground">{flow.title[lang]}</h1>
        <Simulator locale={lang} flowId={flow.id} postTitle={postTitle} />
        {next && (
          <Link href={localePath(lang, `/architecture/${next.id}/`)} className="group mt-8 flex items-center justify-between gap-6 border-y border-border py-5 transition-colors hover:bg-item-hover sm:px-4">
            <span className="min-w-0">
              <span className="block text-meta text-muted-foreground">{text.nextFlow}</span>
              <span className="mt-0.5 block text-item text-foreground group-hover:text-primary">{next.title[lang]}</span>
            </span>
            <ArrowRight className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>
    </div>
  );
}
