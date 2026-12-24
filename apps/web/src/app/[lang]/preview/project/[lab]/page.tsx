import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { getAllLabs } from "@/features/labs/server/labs";
import { labStrings } from "@/features/labs/strings";
import { GuestCtaOrProLock } from "@/features/previews/member-lock";
import { PreviewCta } from "@/features/previews/preview-parts";
import { previewMetadata } from "@/features/previews/seo";
import { getLabPreview } from "@/features/previews/server/data";
import { previewStrings } from "@/features/previews/strings";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { breadcrumbJsonLd, learningResourceJsonLd } from "@/lib/structured-data";

// Bản xem trước của một bài dự án MiniWallet cho khách và máy tìm kiếm: proxy.ts viết lại ngầm /project/<lab>/ sang đây
// khi chưa đăng nhập. Tên, chặng, nhiệm vụ, số bước; các bước để tick, kết quả phải thấy, thử phá, câu hỏi agent hỏi
// lại và editor chạy code dành cho thành viên.

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getAllLabs(params.lang)).map((lab) => ({ lab: lab.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/preview/project/[lab]">): Promise<Metadata> {
  const { lang, lab: slug } = await params;
  if (!isLocale(lang)) return {};
  const preview = await getLabPreview(lang, slug);
  return preview ? previewMetadata(lang, `/project/${slug}/`, `${preview.title}: ${labStrings(lang).title}`, previewStrings(lang).lab.description(preview.title)) : {};
}

export default async function LabPreviewPage({ params }: PageProps<"/[lang]/preview/project/[lab]">) {
  const { lang, lab: slug } = await params;
  if (!isLocale(lang)) notFound();
  const preview = await getLabPreview(lang, slug);
  if (!preview) notFound();
  const labs = labStrings(lang);
  const text = previewStrings(lang).lab;
  const path = `/project/${slug}/`;
  const strings = getStrings(lang);

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <JsonLd
        data={[
          learningResourceJsonLd({ locale: lang, path, name: preview.title, description: text.description(preview.title), resourceType: "Project", keywords: ["MiniWallet", "Spring Boot"], siteName: strings.siteTitle }),
          breadcrumbJsonLd(lang, [
            { name: labs.title, path: "/project/" },
            { name: preview.title, path },
          ]),
        ]}
      />
      <article className="mx-auto max-w-[44rem]">
        <Link href={localePath(lang, "/project/")} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {labs.all}
        </Link>
        <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-ui text-muted-foreground">
          <span className="tabular-nums">{labs.labOf(preview.number, preview.total)}</span>
          {preview.phase && <span>{`${labs.phase(preview.phase.number)}: ${preview.phase.title}`}</span>}
        </p>
        <h1 className="mt-1 text-title-sm text-balance text-foreground sm:text-title">{preview.title}</h1>

        {!preview.task && preview.access === "pro_only" && <p className="mt-5 max-w-prose text-desc text-foreground sm:text-lead">{preview.summary}</p>}
        {preview.task && (
          <section className="mt-6 rounded-2xl bg-muted px-5 py-4" aria-label={text.task}>
            <p className="text-meta font-semibold text-muted-foreground">{text.task}</p>
            <div className="prose mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: preview.task }} />
          </section>
        )}

        <div className="mt-8">
          {preview.access === "free" ? (
            <PreviewCta locale={lang} path={path} title={text.ctaTitle} body={text.ctaBody(preview.stepCount)} />
          ) : (
            <GuestCtaOrProLock locale={lang} variant="lab" proOnly={preview.access === "pro_only"}>
              <PreviewCta locale={lang} path={path} title={text.ctaTitle} body={preview.access === "pro_only" ? text.ctaBodyProOnly(preview.stepCount) : text.ctaBodyPro(preview.stepCount)} />
            </GuestCtaOrProLock>
          )}
        </div>

        {preview.postPath && (
          <Link href={localePath(lang, preview.postPath)} className="mt-6 inline-flex h-9 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
            {text.readPost}
            <ArrowRight className="size-4" />
          </Link>
        )}
      </article>
    </div>
  );
}
