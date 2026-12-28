import { ArrowLeft, Bot, LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { StatementView } from "@/features/coderun/statement-view";
import { labStrings } from "@/features/labs/strings";
import { DifficultyMeter } from "@/features/practice/difficulty-meter";
import { lessonNavOf } from "@/features/learn/server/content";
import { getPracticeExercises } from "@/features/practice/server/catalog";
import { practiceStrings } from "@/features/practice/strings";
import { CodeBlock, PreviewCta } from "@/features/previews/preview-parts";
import { GuestCtaOrProLock } from "@/features/previews/member-lock";
import { previewMetadata } from "@/features/previews/seo";
import { getCodePreview } from "@/features/previews/server/data";
import { previewStrings } from "@/features/previews/strings";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { breadcrumbJsonLd, learningResourceJsonLd } from "@/lib/structured-data";
import { areaNames, type Area } from "@shared/lib/taxonomy";

// Bản xem trước của một bài Luyện code (Java, gồm "Sửa code AI") cho khách và máy tìm kiếm: proxy.ts viết lại ngầm
// /practice/<slug>/ sang đây khi chưa đăng nhập. Đề, độ khó, chủ đề, lời AI và code mẫu (chỉ bài free); chạy, nộp,
// gợi ý, lời giải cần tài khoản. Dữ liệu chỉ từ getCodePreview (không lời giải, không test).

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getPracticeExercises(params.lang)).map((exercise) => ({ slug: exercise.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/preview/practice/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const preview = await getCodePreview(lang, slug);
  return preview ? previewMetadata(lang, `/practice/${slug}/`, `${preview.title}: ${practiceStrings(lang).sectionTitle}`, previewStrings(lang).code.description(preview.title, preview.summary)) : {};
}

export default async function CodePreviewPage({ params }: PageProps<"/[lang]/preview/practice/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const preview = await getCodePreview(lang, slug);
  if (!preview) notFound();
  const practice = practiceStrings(lang);
  const text = previewStrings(lang).code;
  const path = `/practice/${slug}/`;
  const topic = areaNames[preview.topic as Area]?.[lang] ?? preview.topic;
  const strings = getStrings(lang);
  const lesson = await lessonNavOf(lang, { java: slug });

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <JsonLd
        data={[
          learningResourceJsonLd({ locale: lang, path, name: preview.title, description: preview.summary, resourceType: "Exercise", level: practice.difficulty[preview.difficulty], keywords: ["Java", topic, practice.kind[preview.kind]], minutes: preview.minutes, siteName: strings.siteTitle }),
          breadcrumbJsonLd(lang, [
            { name: labStrings(lang).title, path: "/project/" },
            { name: preview.title, path },
          ]),
        ]}
      />
      <article className="mx-auto max-w-[48rem]">
        <Link href={lesson?.listHref ?? `${localePath(lang, "/project/")}#practice`} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {lesson ? `${lesson.listLabel}: ${lesson.position}` : practice.sectionTitle}
        </Link>
        <h1 className="mt-3 text-title-sm text-balance text-foreground sm:text-title">{preview.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
          <DifficultyMeter difficulty={preview.difficulty} label={practice.difficulty[preview.difficulty]} className="text-meta" />
          <span className="inline-flex items-center gap-1.5 text-foreground">
            {preview.kind === "fix-ai" && <Bot className="size-3.5" aria-hidden="true" />}
            {practice.kind[preview.kind]}
          </span>
          <span>{topic}</span>
          <span className="tabular-nums">{practice.minutes(preview.minutes)}</span>
          {preview.access !== "free" && (
            <span className="inline-flex items-center gap-1 font-medium text-primary">
              <LockKeyhole className="size-3.5" aria-hidden="true" />
              {preview.access === "pro_only" ? practice.proOnly : practice.pro}
            </span>
          )}
        </p>
        {preview.aiClaim && (
          <figure className="mt-4 border-l-2 border-primary bg-muted px-4 py-2.5">
            <figcaption className="flex items-center gap-1.5 text-label text-muted-foreground">
              <Bot className="size-3.5" aria-hidden="true" />
              {practice.aiSays}
            </figcaption>
            <blockquote className="mt-1 text-desc text-foreground">“{preview.aiClaim}”</blockquote>
          </figure>
        )}
        {preview.statement ? <StatementView markdown={preview.statement} className="mt-5 text-desc sm:text-lead" /> : <p className="mt-5 max-w-prose text-desc text-foreground sm:text-lead">{preview.summary}</p>}

        {preview.starter ? <CodeBlock label={preview.kind === "fix-ai" ? text.starterFix : text.starter} code={preview.starter} language="java" /> : <p className="mt-8 border border-dashed border-border px-4 py-3 text-ui text-muted-foreground">{preview.access === "pro_only" ? text.proOnly : text.starterPro}</p>}

        <div className="mt-8">
          <GuestCtaOrProLock locale={lang} variant="runner" proOnly={preview.access === "pro_only"}>
            <PreviewCta locale={lang} path={path} title={text.ctaTitle} body={preview.access === "free" ? text.ctaBody : preview.access === "pro_only" ? text.ctaBodyProOnly : text.ctaBodyPro} />
          </GuestCtaOrProLock>
        </div>
      </article>
    </div>
  );
}
