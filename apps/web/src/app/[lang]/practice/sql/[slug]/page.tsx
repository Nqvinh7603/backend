import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { lessonNavOf } from "@/features/learn/server/content";
import { getSqlExercise, getSqlExercises, getSqlSamples, getSqlSchema } from "@/features/sql-practice/server/catalog";
import { SqlSchema, SqlTask } from "@/features/sql-practice/sql-task";
import { SqlWorkbench } from "@/features/sql-practice/sql-workbench";
import { sqlStrings } from "@/features/sql-practice/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return getSqlExercises(params.lang).map((exercise) => ({
    slug: exercise.slug,
  }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/practice/sql/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const exercise = getSqlExercise(lang, slug);
  return exercise ? { title: `${exercise.title}: ${sqlStrings(lang).title}` } : {};
}

// Một bài SQL: màn làm bài cao một màn hình (features/coderun/workspace), cùng khung với bài Java. Trang chỉ mang đề, bảng
// dữ liệu (cột, kiểu, vài dòng mẫu) và code mẫu; kết quả đúng, gợi ý và lời giải tải sau qua route JSON (proxy chặn bài pro).
export default async function SqlExercisePage({ params }: PageProps<"/[lang]/practice/sql/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const all = getSqlExercises(lang);
  const index = all.findIndex((item) => item.slug === slug);
  const exercise = index === -1 ? null : getSqlExercise(lang, slug);
  if (!exercise) notFound();
  const prev = all[index - 1];
  const next = all[index + 1];
  const href = (target: string) => localePath(lang, `/practice/sql/${target}/`);
  const tables = getSqlSchema();
  const samples = getSqlSamples();
  const inputTables = exercise.tables.flatMap((name) => {
    const table = tables.find((item) => item.name === name);
    return table && samples[name] ? [{ table, sample: samples[name] }] : [];
  });

  return (
    <SqlWorkbench
      key={exercise.slug}
      locale={lang}
      exercise={exercise}
      nav={(await lessonNavOf(lang, { sql: slug })) ?? {
        listHref: `${localePath(lang, "/project/")}?track=sql#practice`,
        position: sqlStrings(lang).exerciseOf(index + 1, all.length),
        prev: prev && { href: href(prev.slug), title: prev.title },
        next: next && { href: href(next.slug), title: next.title },
      }}
      task={<SqlTask locale={lang} exercise={exercise} />}
      schema={<SqlSchema locale={lang} tables={tables} related={exercise.tables} samples={samples} />}
      inputTables={inputTables}
      suggestTables={tables.map((table) => ({ name: table.name, isMain: exercise.tables.includes(table.name), columns: table.columns.map(({ name, type }) => ({ name, type })) }))}
    />
  );
}
