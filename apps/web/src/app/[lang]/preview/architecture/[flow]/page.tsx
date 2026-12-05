import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { FlowDiagram } from "@/features/previews/flow-diagram";
import { LinkList, PreviewCta } from "@/features/previews/preview-parts";
import { previewMetadata } from "@/features/previews/seo";
import { getFlowPreview } from "@/features/previews/server/data";
import { previewStrings } from "@/features/previews/strings";
import { orderedFlows, TONE_COLOR } from "@/features/simulations/layout";
import { simulationStrings } from "@/features/simulations/strings";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { breadcrumbJsonLd, learningResourceJsonLd } from "@/lib/structured-data";

// Bản xem trước của một luồng mô phỏng cho khách và máy tìm kiếm: proxy.ts viết lại ngầm /architecture/<id>/ sang đây
// khi chưa đăng nhập (thanh địa chỉ giữ URL chuẩn; gõ thẳng /preview/ thì về URL chuẩn). Tên, luồng dạy gì, sơ đồ tĩnh,
// ba bước đầu, bài và câu hỏi liên quan, lời mời đăng ký. Bộ mô phỏng chạy từng bước chỉ ở trang của thành viên.

export function generateStaticParams() {
  return orderedFlows.map((flow) => ({ flow: flow.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/preview/architecture/[flow]">): Promise<Metadata> {
  const { lang, flow: id } = await params;
  if (!isLocale(lang)) return {};
  const preview = await getFlowPreview(lang, id);
  return preview ? previewMetadata(lang, `/architecture/${id}/`, preview.title, previewStrings(lang).flow.description(preview.summary)) : {};
}

export default async function FlowPreviewPage({ params }: PageProps<"/[lang]/preview/architecture/[flow]">) {
  const { lang, flow: id } = await params;
  if (!isLocale(lang)) notFound();
  const preview = await getFlowPreview(lang, id);
  if (!preview) notFound();
  const sim = simulationStrings(lang);
  const text = previewStrings(lang).flow;
  const strings = getStrings(lang);
  const path = `/architecture/${id}/`;
  const rest = preview.totalSteps - preview.steps.length;

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <JsonLd
        data={[
          learningResourceJsonLd({ locale: lang, path, name: preview.title, description: preview.summary, resourceType: "Simulation", level: sim.level[preview.level], keywords: [preview.category], siteName: strings.siteTitle }),
          breadcrumbJsonLd(lang, [
            { name: sim.title, path: "/architecture/" },
            { name: preview.title, path },
          ]),
        ]}
      />
      <article className="mx-auto max-w-[56rem]">
        <Link href={localePath(lang, "/architecture/")} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {sim.all}
        </Link>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-ui text-muted-foreground">
          <span className="tabular-nums">{sim.flowOf(preview.index + 1, preview.total)}</span>
          <LevelMeter level={preview.level} label={sim.level[preview.level]} className="text-ui" />
          <span>{preview.category}</span>
          <span className="tabular-nums">{sim.stepCount(preview.totalSteps)}</span>
        </p>
        <h1 className="mt-1 text-title-sm text-balance text-foreground sm:text-title">{preview.title}</h1>

        <section className="mt-5 border-l-2 border-primary bg-muted px-4 py-3" aria-labelledby="flow-teaches">
          <h2 id="flow-teaches" className="text-meta font-semibold text-muted-foreground">
            {text.teaches}
          </h2>
          <p className="mt-1 max-w-prose text-lead text-foreground">{preview.summary}</p>
        </section>

        <section className="mt-6 min-w-0 border border-border bg-card" aria-labelledby="flow-diagram">
          <h2 id="flow-diagram" className="sr-only">
            {text.diagram}
          </h2>
          <div className="p-3 sm:p-4">
            <FlowDiagram diagram={preview.diagram} label={preview.title} />
          </div>
          <div className="border-t border-border p-4">
            <h3 className="px-1 text-ui font-bold text-foreground">{text.firstSteps(preview.steps.length, preview.totalSteps)}</h3>
            <ol className="mt-2 grid gap-1">
              {preview.steps.map((step) => (
                <li key={step.number} className="flex items-start gap-3 px-2 py-2 text-ui leading-snug text-foreground">
                  <span className="mt-px flex size-6 shrink-0 items-center justify-center border border-border-strong text-meta font-semibold tabular-nums" style={{ color: step.tone === "ok" ? undefined : TONE_COLOR[step.tone] }}>
                    {step.number}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-meta text-muted-foreground">{step.from === step.to ? `${step.from} (${text.local})` : `${step.from} → ${step.to}`}</span>
                    {step.text}
                  </span>
                </li>
              ))}
              {rest > 0 && <li className="pl-11 text-meta text-muted-foreground">{sim.moreSteps(rest)}</li>}
            </ol>
          </div>
        </section>

        <PreviewCta locale={lang} path={path} title={text.ctaTitle} body={text.ctaBody(rest)} className="mt-6" />

        <LinkList title={text.posts} items={preview.posts.map((post) => ({ title: post.title, href: localePath(lang, post.path) }))} />
        <LinkList title={text.questions} items={preview.questions} />
      </article>
    </div>
  );
}
