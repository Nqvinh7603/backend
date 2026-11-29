import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSqlExercise, getSqlExercises, getSqlSchema } from "@/features/sql-practice/server/catalog";
import { SqlSchema, SqlTask } from "@/features/sql-practice/sql-task";
import { SqlWorkbench } from "@/features/sql-practice/sql-workbench";
import { sqlStrings } from "@/features/sql-practice/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return getSqlExercises(params.lang).map((exercise) => ({ slug: exercise.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/practice/sql/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const exercise = getSqlExercise(lang, slug);
  return exercise ? { title: `${exercise.title}: ${sqlStrings(lang).title}` } : {};
}

// Một bài SQL: hai cột từ lg (đề, gợi ý, bảng dữ liệu | editor, kết quả), bám trái ở màn rộng như mọi công cụ hai khung.
// Trang chỉ mang đề và code mẫu; kết quả đúng, gợi ý và lời giải tải sau qua route JSON (proxy chặn bài pro).
export default async function SqlExercisePage({ params }: PageProps<"/[lang]/practice/sql/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const all = getSqlExercises(lang);
  const index = all.findIndex((item) => item.slug === slug);
  const exercise = index === -1 ? null : getSqlExercise(lang, slug);
  if (!exercise) notFound();
  const text = sqlStrings(lang);
  const prev = all[index - 1];
  const next = all[index + 1];

  return (
    <div className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="max-w-[100rem]">
        <nav className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2" aria-label={text.title}>
          <Link href={localePath(lang, "/practice/sql/")} className="inline-flex min-h-6 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
            ← {text.all}
          </Link>
          <span className="flex gap-4">
            {prev && (
              <Link href={localePath(lang, `/practice/sql/${prev.slug}/`)} prefetch={false} className="inline-flex min-h-6 items-center gap-1 text-ui text-nav-foreground hover:text-foreground" title={prev.title}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                {text.prev}
              </Link>
            )}
            {next && (
              <Link href={localePath(lang, `/practice/sql/${next.slug}/`)} prefetch={false} className="inline-flex min-h-6 items-center gap-1 text-ui text-nav-foreground hover:text-foreground" title={next.title}>
                {text.next}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </span>
        </nav>
        <SqlWorkbench
          key={exercise.slug}
          locale={lang}
          exercise={exercise}
          task={<SqlTask locale={lang} exercise={exercise} number={index + 1} total={all.length} />}
          schema={<SqlSchema locale={lang} tables={getSqlSchema()} related={exercise.tables} />}
        />
      </div>
    </div>
  );
}
