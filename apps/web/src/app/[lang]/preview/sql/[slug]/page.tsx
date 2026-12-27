import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { StatementView } from "@/features/coderun/statement-view";
import { lessonNavOf } from "@/features/learn/server/content";
import { CodeBlock, PreviewCta } from "@/features/previews/preview-parts";
import { GuestCtaOrProLock } from "@/features/previews/member-lock";
import { previewMetadata } from "@/features/previews/seo";
import { getSqlPreview, getSqlPreviewSlugs } from "@/features/previews/server/data";
import { practiceStrings } from "@/features/practice/strings";
import { previewStrings } from "@/features/previews/strings";
import { getSqlSchema } from "@/features/sql-practice/server/catalog";
import { SqlMeta, SqlSchema } from "@/features/sql-practice/sql-task";
import { sqlStrings } from "@/features/sql-practice/strings";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { breadcrumbJsonLd, learningResourceJsonLd } from "@/lib/structured-data";

// Bản xem trước của một bài Luyện SQL cho khách và máy tìm kiếm: proxy.ts viết lại ngầm /practice/sql/<slug>/ sang đây
// khi chưa đăng nhập. Đề, độ khó, bảng dữ liệu (cột, vài dòng mẫu) và SQL ban đầu (chỉ bài free). Chạy truy vấn, chấm,
// gợi ý, lời giải cần tài khoản (kết quả đúng và lời giải ở route JSON, proxy chặn).

export function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return getSqlPreviewSlugs(params.lang).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/preview/sql/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const preview = getSqlPreview(lang, slug);
  return preview ? previewMetadata(lang, `/practice/sql/${slug}/`, `${preview.title}: ${sqlStrings(lang).title}`, previewStrings(lang).sql.description(preview.title, preview.summary)) : {};
}

export default async function SqlPreviewPage({ params }: PageProps<"/[lang]/preview/sql/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const preview = getSqlPreview(lang, slug);
  if (!preview) notFound();
  const sql = sqlStrings(lang);
  const text = previewStrings(lang).sql;
  const path = `/practice/sql/${slug}/`;
  const related = preview.tables.map((item) => item.table.name);
  const samples = Object.fromEntries(preview.tables.flatMap((item) => (item.sample ? [[item.table.name, item.sample]] : [])));
  const strings = getStrings(lang);
  const lesson = await lessonNavOf(lang, { sql: slug });

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <JsonLd
        data={[
          learningResourceJsonLd({ locale: lang, path, name: preview.title, description: preview.summary, resourceType: "Exercise", level: practiceStrings(lang).difficulty[preview.difficulty], keywords: ["SQL", "PostgreSQL", ...related], minutes: preview.minutes, siteName: strings.siteTitle }),
          breadcrumbJsonLd(lang, [
            { name: sql.title, path: "/practice/sql/" },
            { name: preview.title, path },
          ]),
        ]}
      />
      <article className="mx-auto max-w-[48rem]">
        <Link href={lesson?.listHref ?? localePath(lang, "/practice/sql/")} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {lesson ? `${lesson.listLabel}: ${lesson.position}` : sql.title}
        </Link>
        <h1 className="mt-3 text-title-sm text-balance text-foreground sm:text-title">{preview.title}</h1>
        <SqlMeta locale={lang} exercise={preview} className="mt-2" />
        {preview.prompt ? <StatementView markdown={preview.prompt} className="mt-5 text-desc sm:text-lead" /> : <p className="mt-5 max-w-prose text-desc text-foreground sm:text-lead">{preview.summary}</p>}

        {preview.starter ? <CodeBlock label={text.starter} code={preview.starter} language="sql" /> : <p className="mt-8 border border-dashed border-border px-4 py-3 text-ui text-muted-foreground">{preview.access === "pro_only" ? text.proOnly : text.starterPro}</p>}

        <div className="mt-8">
          <GuestCtaOrProLock locale={lang} variant="sql" proOnly={preview.access === "pro_only"}>
            <PreviewCta locale={lang} path={path} title={text.ctaTitle} body={preview.access === "pro_only" ? text.ctaBodyProOnly : text.ctaBody} />
          </GuestCtaOrProLock>
        </div>

        {related.length > 0 && <SqlSchema locale={lang} tables={getSqlSchema().filter((table) => related.includes(table.name))} related={related} samples={samples} />}
      </article>
    </div>
  );
}
