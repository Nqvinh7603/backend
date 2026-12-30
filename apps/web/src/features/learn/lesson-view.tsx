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
import { StageAside, StageBar } from "./stage-bar";
import { learnStrings } from "./strings";
import { TracePlayer } from "./trace-player";
import { lessonPath, PATH_HOME, type LessonInfo, type LessonLink, type LessonLock, type LessonNeighbors, type LessonPart, type LessonPractice, type StagePlace } from "./types";
import "./learn.css";

type Props = { locale: Locale; lesson: LessonInfo; parts: LessonPart[]; headings: Heading[]; lock?: LessonLock; neighbors: LessonNeighbors; practice: LessonPractice | null; questions: LessonLink[]; posts: LessonLink[] };

// Trang một bài học: cột chữ như bài viết, mục lục bên phải từ xl. Đầu trang nói đang ở chặng nào, bài mấy; cuối trang một nút sang bài sau.
export function LessonView({ locale, lesson, parts, headings, lock, neighbors, practice, questions, posts }: Props) {
  const strings = learnStrings(locale);
  const text = strings.lesson;
  const { stage, index, prev } = neighbors;
  const place: StagePlace = {
    stage: { number: stage.number, title: stage.title, href: localePath(locale, `${PATH_HOME}#${stage.id}`) },
    index,
    steps: stage.lessons.map((item) => ({ kind: "lesson", slug: item.slug, title: item.title, href: localePath(locale, lessonPath(item.slug)), isPro: item.isPro })),
  };
  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1140px] gap-12 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:gap-16">
        <div className="mx-auto w-full min-w-0 max-w-[44rem] xl:mx-0">
          <header>
            <StageBar locale={locale} place={place} />
            <h1 className="mt-6 text-title-sm text-balance text-foreground wrap-anywhere sm:text-title">{lesson.title}</h1>
            <p className="mt-2 text-lead text-pretty text-muted-foreground">{lesson.goal}</p>
            <p className="mt-3 flex items-center gap-1.5 text-desc text-muted-foreground tabular-nums">
              <Clock className="size-4" aria-hidden="true" />
              {strings.path.minutes(lesson.minutes)}
            </p>
          </header>
          {lesson.isPro && !lock && <TrialNote locale={locale} kind="posts" note={text.trial} className="mt-6" />}
          <div className="lesson-body mt-8" data-reading>
            {parts.map((part, at) =>
              part.kind === "html" ? (
                <div key={at} className="prose" dangerouslySetInnerHTML={{ __html: part.html }} />
              ) : part.kind === "trace" ? (
                <TracePlayer key={at} locale={locale} lines={part.lines} steps={part.steps} stdin={part.stdin} code={part.code} />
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
          <div data-aside-scroll className="scrollbar-clean sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col gap-10 overflow-y-auto pb-6">
            <TableOfContents headings={headings} title={text.onThisPage} />
            <StageAside locale={locale} place={place} />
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
