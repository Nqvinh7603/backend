import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { labStrings } from "@/features/labs/strings";
import { GradingNote } from "@/features/practice/project-rail";
import { practiceStrings } from "@/features/practice/strings";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { SqlExerciseList } from "@/features/sql-practice/sql-exercise-list";
import { SqlRail } from "@/features/sql-practice/sql-rail";
import { sqlStrings } from "@/features/sql-practice/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/practice/sql">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: sqlStrings(lang).title, description: sqlStrings(lang).sectionLead } : {};
}

// Luyện SQL: mọi bài theo thứ tự dễ → khó, mỗi dòng một bài (độ khó, phút, Sửa SQL của AI, Pro), dấu tích khi đã làm đúng.
// Neo trái, cùng khung với /project/: vùng nội dung từ 72rem có cột phải dính (đã làm đúng theo độ khó, "Tiếp tục",
// cách chấm bài); hẹp hơn thì hai khối đầu nằm trên danh sách, cách chấm bài ở cuối.
export default async function SqlPracticePage({ params }: PageProps<"/[lang]/practice/sql">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = sqlStrings(lang);
  const exercises = getSqlExercises(lang);
  return (
    <PageBody className="@container mx-0 max-w-[104rem]">
      <div className="grid grid-cols-[minmax(0,1fr)] @min-[72rem]:grid-cols-[minmax(0,1fr)_19rem] @min-[72rem]:gap-x-12 @min-[96rem]:grid-cols-[minmax(0,1fr)_22rem] @min-[96rem]:gap-x-16">
        <div className="@min-[72rem]:col-start-1">
          <Link href={localePath(lang, "/project/")} className="inline-flex min-h-6 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
            ← {labStrings(lang).title}
          </Link>
          <PageHeader title={text.title} lead={text.lead} className="mt-3">
            <p className="mt-2 text-meta text-muted-foreground tabular-nums">{text.count(exercises.length, exercises.filter((item) => item.access === "free").length)}</p>
          </PageHeader>
        </div>
        <aside aria-label={practiceStrings(lang).rail.label} className="mt-8 max-w-[60rem] @min-[72rem]:col-start-2 @min-[72rem]:row-span-2 @min-[72rem]:row-start-1 @min-[72rem]:mt-0 @min-[72rem]:max-w-none">
          <div className="grid gap-3 @min-[40rem]:grid-cols-2 scrollbar-clean @min-[72rem]:sticky @min-[72rem]:top-20 @min-[72rem]:max-h-[calc(100dvh-6rem)] @min-[72rem]:grid-cols-1 @min-[72rem]:content-start @min-[72rem]:gap-4 @min-[72rem]:overflow-y-auto @min-[72rem]:pb-6">
            <SqlRail locale={lang} exercises={exercises.map(({ slug, title, difficulty }) => ({ slug, title, difficulty }))} />
            <GradingNote locale={lang} items={["sql", "solution"]} className="hidden @min-[72rem]:block" />
          </div>
        </aside>
        <div className="mt-8 max-w-[60rem] min-w-0 @min-[72rem]:col-start-1 @min-[72rem]:max-w-none">
          <SqlExerciseList locale={lang} exercises={exercises} />
          <GradingNote locale={lang} items={["sql", "solution"]} className="mt-14 max-w-prose @min-[72rem]:hidden" />
        </div>
      </div>
    </PageBody>
  );
}
