import { ChevronLeft, Clock } from "lucide-react";
import Link from "next/link";
import { MemberLink } from "@/features/access/member-link";
import { PostPaywall } from "@/features/posts/components/post-paywall";
import { TableOfContents } from "@/features/posts/components/table-of-contents";
import type { Heading } from "@/features/posts/server/markdown";
import { TrialNote } from "@/features/pro/trial-note";
import { RememberLocked } from "@/features/pro/unlock-note";
import { localePath, type Locale } from "@/lib/i18n";
import { FinishLesson } from "./finish-lesson";
import { PracticeCard } from "./practice-card";
import { learnStrings } from "./strings";
import { TracePlayer } from "./trace-player";
import { lessonPath, PATH_HOME, type LessonInfo, type LessonLink, type LessonLock, type LessonNeighbors, type LessonPart, type LessonPractice } from "./types";
import "./learn.css";

type Props = { locale: Locale; lesson: LessonInfo; parts: LessonPart[]; headings: Heading[]; lock?: LessonLock; neighbors: LessonNeighbors; practice: LessonPractice | null; questions: LessonLink[]; posts: LessonLink[] };

// Trang một bài học: cột chữ như bài viết, mục lục bên phải từ xl. Đầu trang nói đang ở chặng nào, bài mấy; cuối trang một nút sang bài sau.
export function LessonView({ locale, lesson, parts, headings, lock, neighbors, practice, questions, posts }: Props) {
  const strings = learnStrings(locale);
  const text = strings.lesson;
  const { stage, index, prev } = neighbors;
  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1140px] gap-12 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:gap-16">
        <div className="mx-auto w-full min-w-0 max-w-[44rem] xl:mx-0">
          <header>
            <Link href={localePath(locale, `${PATH_HOME}#${stage.id}`)} className="inline-flex items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
              <ChevronLeft className="size-4" aria-hidden="true" />
              {strings.path.stage(stage.number)}: {stage.title}
            </Link>
            <h1 className="mt-4 text-title-sm text-balance text-foreground wrap-anywhere sm:text-title">{lesson.title}</h1>
            <p className="mt-2 text-lead text-pretty text-muted-foreground">{lesson.goal}</p>
            <div className="mt-4 flex items-center gap-4 text-desc text-muted-foreground tabular-nums">
              <span className="font-semibold text-foreground">{text.of(index + 1, stage.lessons.length)}</span>
              <span className="h-1 min-w-0 max-w-48 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${((index + 1) / stage.lessons.length) * 100}%` }} />
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="size-4" aria-hidden="true" />
                {strings.path.minutes(lesson.minutes)}
              </span>
            </div>
          </header>
          {lesson.isPro && !lock && <TrialNote locale={locale} kind="posts" note={text.trial} className="mt-6" />}
          <div className="lesson-body mt-8" data-reading>
            {parts.map((part, at) =>
              part.kind === "html" ? (
                <div key={at} className="prose" dangerouslySetInnerHTML={{ __html: part.html }} />
              ) : part.kind === "trace" ? (
                <TracePlayer key={at} locale={locale} lines={part.lines} steps={part.steps} stdin={part.stdin} />
              ) : practice ? (
                <PracticeCard key={at} locale={locale} practice={practice} />
              ) : null,
            )}
          </div>
          {lock ? (
            <>
              <RememberLocked title={lesson.title} />
              <PostPaywall locale={locale} access="pro" minutes={lock.minutes} outline={lock.outline} trialHref={localePath(locale, lessonPath(lesson.slug))} isLesson />
            </>
          ) : (
            <FinishLesson locale={locale} slug={lesson.slug} neighbors={neighbors} />
          )}
          {prev && (
            <Link href={localePath(locale, lessonPath(prev.slug))} className="mt-4 inline-flex min-h-9 items-center gap-1 text-ui text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              <ChevronLeft className="size-4" aria-hidden="true" />
              {text.prev(prev.title)}
            </Link>
          )}
          {(questions.length > 0 || posts.length > 0) && (
            <section aria-labelledby="more" className="mt-12">
              <h2 id="more" className="text-subhead text-foreground">
                {text.more}
              </h2>
              <p className="text-desc text-muted-foreground">{text.moreBody}</p>
              <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                <LinkList title={text.questions} links={questions} />
                <LinkList title={text.posts} links={posts} />
              </div>
            </section>
          )}
        </div>
        <aside className="hidden xl:block">
          <div className="scrollbar-clean sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pb-6">
            <TableOfContents headings={headings} title={text.onThisPage} />
          </div>
        </aside>
      </div>
    </article>
  );
}

function LinkList({ title, links }: { title: string; links: LessonLink[] }) {
  if (links.length === 0) return null;
  return (
    <div className="min-w-0">
      <h3 className="text-label text-muted-foreground">{title}</h3>
      <ul className="mt-1">
        {links.map((link) => (
          <li key={link.href}>
            <MemberLink href={link.href} className="block py-1.5 text-ui text-foreground underline-offset-4 wrap-anywhere hover:text-primary hover:underline">
              {link.title}
            </MemberLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
