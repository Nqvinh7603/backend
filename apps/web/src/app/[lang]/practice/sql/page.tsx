import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { labStrings } from "@/features/labs/strings";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { SqlExerciseList } from "@/features/sql-practice/sql-exercise-list";
import { sqlStrings } from "@/features/sql-practice/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/practice/sql">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: sqlStrings(lang).title, description: sqlStrings(lang).sectionLead } : {};
}

// Luyện SQL: mọi bài theo thứ tự dễ → khó, mỗi dòng một bài (độ khó, phút, Sửa SQL của AI, Pro), dấu tích khi đã làm đúng.
export default async function SqlPracticePage({ params }: PageProps<"/[lang]/practice/sql">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = sqlStrings(lang);
  const exercises = getSqlExercises(lang);
  return (
    <PageBody className="max-w-[52rem]">
      <Link href={localePath(lang, "/project/")} className="inline-flex min-h-6 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
        ← {labStrings(lang).title}
      </Link>
      <PageHeader title={text.title} lead={text.lead} className="mt-3">
        <p className="mt-2 text-meta text-muted-foreground tabular-nums">{text.count(exercises.length, exercises.filter((item) => item.access === "free").length)}</p>
      </PageHeader>
      <div className="mt-8">
        <SqlExerciseList locale={lang} exercises={exercises} />
      </div>
    </PageBody>
  );
}
