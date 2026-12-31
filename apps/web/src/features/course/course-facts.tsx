import { BookOpen, CircleCheck, Clock, Tag, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatHours, totalHours } from "./curriculum";
import { courseStrings } from "./strings";
import { doneCount, type CourseOutline } from "./types";

// Số chương, số giờ (khi khoá đã đủ chương), giá hoặc quyền đang có, số người tham gia nếu có, rồi vạch tiến độ khi đang học.
export function CourseFacts({ locale, course, price, status, className }: { locale: Locale; course: CourseOutline; price?: string | null; status?: string | null; className?: string }) {
  const t = courseStrings(locale);
  const { chapters, plannedChapters } = course;
  const isComplete = chapters.length >= plannedChapters;
  const hours = isComplete ? totalHours(chapters) : null;
  const done = doneCount(chapters);
  return (
    <div className={cn("grid gap-3", className)}>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-ui text-foreground tabular-nums">
        <Fact icon={<BookOpen />}>{isComplete ? t.chapters.count(chapters.length) : `${chapters.length}/${plannedChapters} ${t.stats.chapters}`}</Fact>
        {hours && <Fact icon={<Clock />}>{t.chapters.hours(formatHours(hours))}</Fact>}
        {price && <Fact icon={<Tag />}>{price}</Fact>}
        {status && <Fact icon={<CircleCheck />}>{status}</Fact>}
        {course.learners ? <Fact icon={<Users />}>{t.learners(course.learners)}</Fact> : null}
      </ul>
      {done > 0 && (
        <div className="grid w-64 max-w-full gap-1.5">
          <p className="text-ui text-foreground tabular-nums">{`${done}/${chapters.length} ${t.stats.done}`}</p>
          <Progress value={(done / chapters.length) * 100} aria-label={t.stats.done} />
        </div>
      )}
    </div>
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
      {icon}
      <span>{children}</span>
    </li>
  );
}
