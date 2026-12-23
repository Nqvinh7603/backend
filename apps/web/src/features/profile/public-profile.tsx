import { Flame, Languages, MessagesSquare, Route, Trophy } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatDate } from "@shared/lib/i18n";
import { profileStrings } from "./strings";
import type { profileSummary } from "./summary";
import type { PublicProfile } from "./types";
import { VerifiedLevelBadge } from "./verified-level-badge";

// Trang /u/<tên>: danh tính, bốn số chính, dải 14 ngày, tiến độ theo chặng. Bốn số nằm chung một thẻ.
export function PublicProfileView({ locale, profile, summary }: { locale: Locale; profile: PublicProfile; summary: ReturnType<typeof profileSummary> }) {
  const text = profileStrings(locale).profile;
  const { stats } = profile;
  const name = profile.name ?? profile.username;
  const tiles = [
    { icon: Flame, label: text.streak, value: text.days(stats.streak), note: text.longest(stats.longestStreak) },
    { icon: MessagesSquare, label: text.questions, value: `${summary.questionsLearned}`, note: `/ ${summary.questionTotal}` },
    { icon: Route, label: text.stages, value: `${summary.stagesDone}`, note: `/ ${summary.stageTotal}` },
    { icon: Languages, label: text.vocab, value: `${stats.vocabLearned}`, note: `${text.posts}: ${summary.postsRead} / ${summary.postTotal}` },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-center gap-5">
        <Avatar className="size-20 shrink-0 border border-border">
          {profile.avatarUrl && <AvatarImage src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" />}
          <MemberFallback id={profile.username} name={name} className="text-title" />
        </Avatar>
        <div className="min-w-0">
          <h1 className="text-title text-balance text-foreground">{name}</h1>
          <p className="mt-1 flex flex-wrap gap-x-5 text-meta font-medium text-muted-foreground">
            <span>@{profile.username}</span>
            <span>{text.joined(formatDate(new Date(profile.joinedAt), locale))}</span>
          </p>
          <VerifiedLevelBadge locale={locale} verified={profile.verifiedLevel} />
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-clip rounded-2xl border border-border bg-border lg:grid-cols-4">
        {tiles.map(({ icon: Icon, label, value, note }) => (
          <div key={label} className="flex flex-col gap-1 bg-card p-4 sm:p-5">
            <dt className="flex items-center gap-2 text-caption text-muted-foreground">
              <Icon className="size-3.5" aria-hidden="true" />
              {label}
            </dt>
            <dd className="text-stat text-primary tabular-nums">{value}</dd>
            <dd className="text-meta text-muted-foreground tabular-nums">{note}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="activity-title">
        <h2 id="activity-title" className="text-subhead text-foreground">
          {text.activity}
        </h2>
        <ol className="mt-3 grid grid-cols-14 gap-1" aria-label={text.activity}>
          {stats.activity.map((day) => (
            <li key={day.day} title={`${day.day}: ${day.count}`} className={cn("aspect-square rounded-[3px] border border-border", day.count === 0 ? "bg-card" : "bg-primary")} style={day.count > 0 ? { opacity: 0.35 + 0.65 * (day.count / summary.maxActivity) } : undefined}>
              <span className="sr-only">
                {day.day}: {day.count}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-desc text-muted-foreground">
          {stats.lastActiveDay ? `${text.recent(stats.activeDaysWeek, stats.questionsWeek)} ${text.lastActive(formatDate(new Date(stats.lastActiveDay), locale))}` : text.never}
        </p>
      </section>

      <section aria-labelledby="stages-title">
        <h2 id="stages-title" className="text-subhead text-foreground">
          {text.stageList}
        </h2>
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {summary.stages
            .filter((stage) => stage.total > 0)
            .map((stage) => (
              <li key={stage.id} className="grid grid-cols-[minmax(0,1fr)_6rem_3.5rem] items-center gap-4 py-2.5">
                <span className="truncate text-ui text-foreground" title={stage.title}>{stage.title}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.round((stage.read / stage.total) * 100)}%` }} />
                </span>
                <span className="text-right text-meta text-muted-foreground tabular-nums">
                  {stage.read}/{stage.total}
                </span>
              </li>
            ))}
        </ul>
      </section>

      <p className="flex flex-wrap items-center justify-between gap-3 text-meta text-muted-foreground">
        {text.updated}
        <Link href={localePath(locale, "/leaderboard/")} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
          <Trophy className="size-4" />
          {text.leaderboard}
        </Link>
      </p>
    </div>
  );
}
