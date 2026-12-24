"use client";

import { ArrowRight } from "lucide-react";
import { MemberLink } from "@/features/access/member-link";
import { TopicTile } from "@/features/interview/topic-tile";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { stageLook } from "@/features/roadmap/stage-look";
import { emptyStore } from "@/features/progress/schema";
import { localePath, type Locale } from "@/lib/i18n";
import { overview, type OverviewCatalog } from "./overview";
import { meStrings } from "./strings";
import "./me.css";

// Tiến độ: tám chặng là tám ô chủ đề có vạch theo số bài đã đọc, rồi câu phỏng vấn và bài tập. Người mới thấy đúng khung này với số 0,
// nên không cần khung chờ riêng và số về muộn không đẩy gì.
export function ProgressOverview({ locale, catalog }: { locale: Locale; catalog: OverviewCatalog }) {
  const text = meStrings(locale).progress;
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  const href = (path: string) => localePath(locale, path);
  const data = overview(isHydrated ? store : emptyStore(), catalog, now);
  const average = data.mock.average.toLocaleString(locale === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 1 });

  return (
    <>
      <div className="me-head">
        <h2 className="text-heading text-foreground">{text.roadmap}</h2>
        <p className="text-lead text-muted-foreground tabular-nums">{text.roadmapSummary(data.posts.read, data.posts.total)}</p>
      </div>
      <ul className="me-stages">
        {data.stages.map((stage) => (
          <li key={stage.id} className="min-w-0">
            <TopicTile {...stageLook(stage.id)} title={stage.title} count={stage.read} unit={text.unit(stage.total)} href={href(`/roadmap/#${stage.id}`)} aria-label={text.stagePart(stage.title, stage.read, stage.total)} className="me-stage">
              <span className="me-track" data-empty={stage.read === 0 || undefined} aria-hidden="true">
                <span style={{ width: `${stage.total ? Math.max(5, Math.min(100, (stage.read / stage.total) * 100)) : 0}%` }} />
              </span>
            </TopicTile>
          </li>
        ))}
      </ul>
      <div className="me-totals">
        <section className="me-total" aria-labelledby="progress-interview">
          <Head id="progress-interview" title={text.interview} href={href("/interview/review/")} action={text.open} />
          <p className="flex flex-wrap items-baseline gap-x-3 text-foreground tabular-nums">
            <span className="me-total-number">{data.questions.learned}</span>
            <span className="text-subhead">{text.ofQuestions(data.questions.total)}</span>
          </p>
          <Meter value={data.questions.learned} total={data.questions.total} />
          <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-1 text-lead text-foreground">
            <div className="flex gap-2">
              <dt>{text.due}:</dt>
              <dd className="font-semibold tabular-nums">{data.questions.due}</dd>
            </div>
            <div className="flex gap-2">
              <dt>{text.mock}:</dt>
              <dd className="font-semibold tabular-nums">{text.mockSummary(data.mock.count, average)}</dd>
            </div>
          </dl>
        </section>
        <section className="me-total" aria-labelledby="progress-labs">
          <Head id="progress-labs" title={text.labs} href={href("/project/")} action={text.open} />
          <p className="flex flex-wrap items-baseline gap-x-3 text-foreground tabular-nums">
            <span className="me-total-number">{data.labs.done}</span>
            <span className="text-subhead">{text.unit(data.labs.total)}</span>
          </p>
          <Meter value={data.labs.done} total={data.labs.total} />
          <p className="mt-3 min-h-[26px] text-lead text-foreground tabular-nums">{text.labsDoing(data.labs.doing)}</p>
        </section>
      </div>
    </>
  );
}

function Head({ id, title, href, action }: { id: string; title: string; href: string; action: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className="text-subhead text-foreground">
        {title}
      </h2>
      <MemberLink href={href} className="group inline-flex min-h-11 items-center gap-1.5 text-ui font-semibold text-primary">
        {action}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </MemberLink>
    </div>
  );
}

function Meter({ value, total }: { value: number; total: number }) {
  return (
    <span className="me-meter" aria-hidden="true">
      <span style={{ width: `${total ? Math.min(100, (value / total) * 100) : 0}%` }} />
    </span>
  );
}
