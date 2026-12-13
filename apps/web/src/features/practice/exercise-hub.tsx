"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CheckDraw } from "@/components/ui/check-draw";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { awsLabHref } from "@/features/aws-labs/gate";
import { fetchAwsLabs } from "@/features/aws-labs/api";
import type { AwsLabListItem } from "@/features/aws-labs/types";
import { fetchLabs } from "@/features/incident-labs/api";
import type { LabListItem } from "@/features/incident-labs/types";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { fetchReviewList, REVIEW_LIST_KEY } from "@/features/review-pr/review-rows";
import { reviewStatus, REVIEW_DIFFICULTY } from "@/features/review-pr/review-status";
import type { ReviewListItem } from "@/features/review-pr/types";
import { progressKey } from "@/features/sql-practice/attempts";
import { loadShared, readCached } from "@/lib/cached-resource";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { exerciseTabHref, type ExerciseTab, type ExerciseTabAccess } from "./exercise-tabs";
import { heroNext, kindCard, lockedCount, overall, PRO_REF_PATH, type HubAccess, type HubItem, type HubPreview, type KindCard, type KindInput, type KindKey, type Viewer } from "./hub-model";
import { hubStrings, type HubStrings } from "./hub-strings";
import { DifficultyChip } from "./list-ui";
import { usePracticeStatus } from "./practice-status";
import { practiceStrings } from "./strings";
import type { Difficulty } from "./types";

// Đầu trang Bài tập (13/12/2026): khối "bài tiếp theo" (tên bài, nút chính, xem trước code thật của bài) rồi một thẻ cho
// mỗi loại bài. Thẻ cũng là hàng tab (một URL mỗi loại, exercise-tabs.ts): không có thanh tab thứ hai. Khách và người
// chưa mở loại bài có cổng nào thì thẻ dẫn tới mục trên cùng trang (#practice, #miniwallet). Mọi chỗ đổi sau /api/me
// hay sau khi tải danh sách đều giữ sẵn chỗ (CLS 0): chỉ chữ trong ô đổi, ô không đổi cỡ.

export type HubCodeItem = { slug: string; title: string; access: HubAccess; difficulty: Difficulty; minutes: number };
export type HubLab = { slug: string; title: string; access: HubAccess; total: number; phase: number; task: string };
export type HubPhase = { id: string; number: number; title: string };
// previews: "java:<slug>" / "sql:<slug>" → các dòng đầu của code mẫu (server đã bỏ bài pro_only).
export type HubData = { java: HubCodeItem[]; sql: HubCodeItem[]; labs: HubLab[]; phases: HubPhase[]; previews: Record<string, string[]> };

const LEVEL_DIFFICULTY: Record<string, Difficulty> = { JUNIOR: "easy", MID: "medium", SENIOR: "hard", junior: "easy", mid: "medium", senior: "hard" };

type Remote<T> = { items: T[] | null; failed: boolean };

// Danh sách của loại bài có cổng: cùng bộ nhớ với danh sách của tab (lib/cached-resource.ts), nên mở tab sau đó là có ngay.
function useGatedList<T>(key: string, fetcher: () => Promise<{ items: T[] }>, enabled: boolean): Remote<T> {
  const [state, setState] = useState<Remote<T>>(() => ({ items: readCached<{ items: T[] }>(key)?.items ?? null, failed: false }));
  useEffect(() => {
    if (!enabled) return;
    let isCurrent = true;
    loadShared(key, fetcher)
      .then((data) => isCurrent && setState({ items: data.items, failed: false }))
      .catch(() => isCurrent && setState((current) => (current.items ? current : { items: [], failed: true })));
    return () => {
      isCurrent = false;
    };
    // fetcher là hàm module cố định cho mỗi khoá.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return state;
}

const byOrder = <T extends { order: number }>(items: T[]) => [...items].sort((a, b) => a.order - b.order);

export function useHubModel(locale: Locale, data: HubData, access: ExerciseTabAccess) {
  const { user, isLoading } = useCurrentUser();
  const { statusOf, phase } = usePracticeStatus();
  const store = useProgress();
  const isHydrated = useHydrated();
  const reviews = useGatedList<ReviewListItem>(REVIEW_LIST_KEY, fetchReviewList, access.reviewPr);
  const incidents = useGatedList<LabListItem>("incident-labs", fetchLabs, access.incidentLabs);
  const aws = useGatedList<AwsLabListItem>("aws-labs", fetchAwsLabs, access.awsLabs === true);
  const viewer: Viewer | null = isLoading ? null : !user ? "guest" : isProUser(user) ? "pro" : "member";

  return useMemo(() => {
    const preview = (track: "java" | "sql", slug: string): HubPreview | undefined => {
      const lines = data.previews[`${track}:${slug}`];
      return lines ? { file: track === "java" ? "Main.java" : "query.sql", lines, code: true } : undefined;
    };
    const codeReady = viewer !== null && (viewer === "guest" || (phase !== "loading" && isHydrated));
    const code: HubItem[] | null = codeReady
      ? [
          ...data.java.map((item) => ({ ...item, track: "java", href: localePath(locale, `/practice/${item.slug}/`), status: statusOf(item.slug) ?? "todo", preview: preview("java", item.slug) }) satisfies HubItem),
          ...data.sql.map((item) => ({ ...item, track: "sql", href: localePath(locale, `/practice/sql/${item.slug}/`), status: isHydrated && store.solved?.[progressKey(item.slug)] ? "done" : "todo", preview: preview("sql", item.slug) }) satisfies HubItem),
        ]
      : null;
    const labDone = (lab: HubLab) => (isHydrated ? Math.min(store.labs?.[lab.slug]?.length ?? 0, lab.total) : 0);
    const project: HubItem[] | null = codeReady
      ? data.labs.map((lab) => {
          const done = labDone(lab);
          return { slug: lab.slug, title: lab.title, access: lab.access, track: "lab", href: localePath(locale, `/project/${lab.slug}/`), status: lab.total > 0 && done >= lab.total ? "done" : done > 0 ? "attempted" : "todo", preview: { file: "README.md", lines: [lab.task], code: false } } satisfies HubItem;
        })
      : null;
    const inputs: KindInput[] = [{ key: "code", items: code }];
    if (access.reviewPr)
      inputs.push({
        key: "review-pr",
        failed: reviews.failed,
        items: reviews.items && byOrder(reviews.items).map((item) => ({ slug: item.slug, title: item.title[locale], access: "free", track: "review-pr", href: localePath(locale, `/review-pr/${item.slug}/`), status: reviewStatus(item), difficulty: REVIEW_DIFFICULTY[item.level], minutes: item.minutes, preview: { file: `PR · ${item.files} files`, lines: [item.title[locale]], code: false } }) satisfies HubItem),
      });
    if (access.incidentLabs)
      inputs.push({
        key: "incident-labs",
        failed: incidents.failed,
        items: incidents.items && byOrder(incidents.items).map((item) => ({ slug: item.slug, title: item.title[locale], access: "free", track: "incident-labs", href: localePath(locale, `/incident-labs/${item.slug}/`), status: item.active || (item.attempts > 0 && item.best === null) ? "attempted" : item.best !== null ? "done" : "todo", difficulty: LEVEL_DIFFICULTY[item.level], minutes: item.minutes, preview: { file: item.service, lines: [`[${item.severity}] ${item.alert[locale]}`, "", item.summary[locale]], code: false } }) satisfies HubItem),
      });
    if (access.awsLabs)
      inputs.push({
        key: "aws-labs",
        failed: aws.failed,
        items: aws.items && byOrder(aws.items).map((item) => ({ slug: item.slug, title: item.title[locale], access: item.access === "FREE" ? "free" : item.locked ? "pro_only" : "pro", track: "aws-labs", href: awsLabHref(locale, item.slug), status: item.passed ? "done" : item.runs > 0 ? "attempted" : "todo", difficulty: LEVEL_DIFFICULTY[item.level], minutes: item.minutes, preview: { file: item.mode === "TERRAFORM" ? "main.tf" : "lab.sh", lines: [`# ${item.summary[locale]}`], code: false } }) satisfies HubItem),
      });
    inputs.push({ key: "project", items: project });
    const cards = viewer ? inputs.map((input) => kindCard(input, viewer)) : inputs.map((input) => kindCard({ key: input.key, items: null }, "guest"));
    const phases = data.phases
      .map((item) => {
        const labs = data.labs.filter((lab) => lab.phase === item.number);
        return { ...item, total: labs.length, done: labs.filter((lab) => lab.total > 0 && labDone(lab) >= lab.total).length };
      })
      .filter((item) => item.total > 0);
    return { viewer, cards, phases, locked: viewer ? lockedCount(inputs, viewer) : 0 };
  }, [viewer, phase, isHydrated, data, locale, statusOf, store.solved, store.labs, access, reviews, incidents, aws]);
}

export type HubModel = ReturnType<typeof useHubModel>;

// ——— Khối "bài tiếp theo" ———

export function HubHero({ locale, model }: { locale: Locale; model: HubModel }) {
  const t = hubStrings(locale);
  const { viewer, cards, locked } = model;
  const isReady = viewer !== null && cards.every((card) => card.total !== null);
  const next = isReady ? heroNext(cards) : null;
  const total = isReady && viewer !== "guest" ? overall(cards) : null;
  const card = next ? cards.find((item) => item.next === next) : undefined;
  const label = !isReady ? "" : !next ? t.hero.allDone : next.status === "attempted" ? t.hero.started : viewer === "guest" || (total && total.done === 0) ? t.hero.first : t.hero.label;
  const action = card?.action === "continue" ? t.action.continue : t.action.start;
  return (
    <section aria-labelledby="hub-next-title" className="mt-6 grid border border-border bg-card @min-[52rem]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex min-w-0 flex-col p-5 @min-[40rem]:p-6">
        <p className="h-5 text-meta text-muted-foreground">
          {isReady ? (
            <>
              {label}
              {next && <span> · {t.tracks[next.track]}</span>}
            </>
          ) : (
            <Pulse className="h-4 w-32" />
          )}
        </p>
        <h2 id="hub-next-title" className="mt-2 line-clamp-3 min-h-24 text-heading @min-[40rem]:line-clamp-2 @min-[40rem]:min-h-16 text-balance text-foreground wrap-anywhere">
          {isReady ? (next ? next.title : t.hero.allDoneLead) : <Pulse className="h-7 w-4/5" />}
        </h2>
        <p className="mt-2 flex h-6 items-center gap-3 text-meta text-muted-foreground">
          {next?.difficulty && <DifficultyChip difficulty={next.difficulty} label={practiceStrings(locale).difficulty[next.difficulty]} />}
          {next?.minutes ? <span className="tabular-nums">{t.minutes(next.minutes)}</span> : null}
        </p>
        <div className="mt-5 flex min-h-10 flex-wrap items-center gap-x-5 gap-y-3">
          {next ? (
            <Button asChild className="press">
              <Link href={next.href} prefetch={false}>
                {action}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            !isReady && <Pulse className="h-10 w-32" />
          )}
          {isReady && locked > 0 && (
            <Link href={localePath(locale, PRO_REF_PATH)} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
              <LockKeyhole className="size-4" aria-hidden="true" />
              {t.hero.unlock}
              <span className="font-normal text-muted-foreground">· {t.hero.locked(locked)}</span>
            </Link>
          )}
        </div>
        <div className="mt-auto pt-6">
          <div className="flex h-5 items-center justify-between gap-3 text-meta text-muted-foreground">
            {total ? (
              <span className="tabular-nums">{t.hero.overall(total.done, total.total)}</span>
            ) : viewer === "guest" ? (
              <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/project/"))}`} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
                {t.hero.guestSave}
              </Link>
            ) : null}
          </div>
          <Bar done={total?.done ?? 0} total={total?.total ?? 0} className="mt-2" />
        </div>
      </div>
      <CodePane label={t.hero.preview} preview={next?.preview} isLoading={!isReady} />
    </section>
  );
}

const JAVA_WORDS = /\b(public|private|protected|class|record|interface|static|final|void|return|new|if|else|for|while|import|package|throws|throw|try|catch|int|long|boolean|var|String|List|Map)\b/;
const SQL_WORDS = /\b(SELECT|FROM|WHERE|JOIN|LEFT|INNER|ON|GROUP|BY|ORDER|HAVING|LIMIT|AS|AND|OR|COUNT|SUM|WITH|DESC|ASC|DISTINCT)\b/;

// Tô từ khoá bằng màu nhấn, chú thích màu phụ: đủ để đọc ra là code thật mà không cần thư viện tô màu.
function Tinted({ line, words }: { line: string; words: RegExp }) {
  const comment = line.search(/\/\/|--|#/);
  const body = comment >= 0 ? line.slice(0, comment) : line;
  const parts = body.split(new RegExp(words.source, "g"));
  return (
    <>
      {parts.map((part, index) => (index % 2 === 1 ? <span key={index} className="text-primary">{part}</span> : <Fragment key={index}>{part}</Fragment>))}
      {comment >= 0 && <span className="text-muted-foreground">{line.slice(comment)}</span>}
    </>
  );
}

const PANE_LINES = 11;

function CodePane({ label, preview, isLoading }: { label: string; preview?: HubPreview; isLoading: boolean }) {
  const words = preview?.file.endsWith(".sql") ? SQL_WORDS : JAVA_WORDS;
  return (
    <figure aria-label={label} className="min-w-0 border-t border-border bg-background @min-[52rem]:border-t-0 @min-[52rem]:border-l">
      <figcaption className="flex h-10 items-center justify-between gap-3 border-b border-border px-4 text-meta text-muted-foreground">
        <span className="truncate font-mono text-foreground">{preview?.file ?? ""}</span>
        <span className="shrink-0">{label}</span>
      </figcaption>
      <div className="h-40 overflow-hidden px-4 py-3 font-mono text-meta @min-[40rem]:h-[15.25rem]" aria-hidden={isLoading || undefined}>
        {isLoading || !preview ? (
          <div className="grid gap-2 pt-1">{[72, 48, 60, 36, 54].map((w) => <Pulse key={w} className="h-3" style={{ width: `${w}%` }} />)}</div>
        ) : preview.code ? (
          <ol className="grid">
            {preview.lines.slice(0, PANE_LINES).map((line, index) => (
              <li key={index} className="grid grid-cols-[2rem_minmax(0,1fr)] whitespace-pre text-foreground/90">
                <span className="pr-3 text-right text-muted-foreground/70 tabular-nums select-none">{index + 1}</span>
                <span className="overflow-hidden text-ellipsis">
                  <Tinted line={line} words={words} />
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="font-sans text-desc whitespace-pre-wrap text-muted-foreground wrap-anywhere">
            {preview.lines.map((line, index) => (
              <p key={index} className={index === 0 ? "text-foreground" : undefined}>
                {line || " "}
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}

// ——— Thẻ loại bài ———

const GRID: Record<number, string> = {
  2: "@min-[40rem]:grid-cols-2",
  3: "@min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-3",
  4: "@min-[40rem]:grid-cols-2 @min-[80rem]:grid-cols-4",
  5: "@min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-3 @min-[92rem]:grid-cols-5",
};

const TAB_OF: Record<KindKey, ExerciseTab> = { code: "code", "review-pr": "review-pr", "incident-labs": "incident-labs", "aws-labs": "aws-labs", project: "project" };

export function KindCards({ locale, model, tab }: { locale: Locale; model: HubModel; tab: ExerciseTab | null }) {
  const t = hubStrings(locale);
  return (
    <nav aria-label={t.kindsLabel} className="mt-4">
      <ol className={cn("grid gap-3", GRID[model.cards.length] ?? GRID[5])}>
        {model.cards.map((card) => (
          <KindCardView
            key={card.key}
            locale={locale}
            card={card}
            viewer={model.viewer}
            phases={model.phases}
            href={tab ? exerciseTabHref(locale, TAB_OF[card.key]) : card.key === "project" ? "#miniwallet" : "#practice"}
            isActive={tab === TAB_OF[card.key]}
          />
        ))}
      </ol>
    </nav>
  );
}

export function KindCardView({ locale, card, viewer, phases, href, isActive }: { locale: Locale; card: KindCard; viewer: Viewer | null; phases: HubModel["phases"]; href: string; isActive: boolean }) {
  const t = hubStrings(locale);
  const kind = t.kinds[card.key];
  const isDone = card.total !== null && card.total > 0 && card.done === card.total;
  const actionHref = card.action === "unlock" ? localePath(locale, PRO_REF_PATH) : card.next?.href ?? href;
  return (
    <li data-kind={card.key} data-active={isActive || undefined} className={cn("lift relative flex min-w-0 flex-col border bg-card", isActive ? "border-primary" : "border-border")}>
      <KindVisual kind={card.key} t={t} phases={phases} />
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-item text-foreground">
          <Link href={href} scroll={href.startsWith("#") ? undefined : false} aria-current={isActive ? "page" : undefined} className="outline-none after:absolute after:inset-0 hover:text-primary focus-visible:after:inset-ring-2 focus-visible:after:inset-ring-ring">
            {kind.title}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 min-h-10 text-desc text-muted-foreground">{kind.lead}</p>
        <div className="mt-auto pt-4">
          <p className="flex h-5 items-center justify-between gap-3 text-meta text-muted-foreground">
            {card.total === null ? (
              <Pulse className="h-3.5 w-24" />
            ) : card.failed ? (
              <span>{t.loadError}</span>
            ) : (
              <span className="flex min-w-0 items-center gap-2 truncate">
                <span className="tabular-nums">{t.count(card.total)}</span>
                {card.tier && <TierMark tier={card.tier} t={t} />}
              </span>
            )}
            {isDone ? (
              <span className="inline-flex shrink-0 items-center gap-1 font-medium text-success">
                <CheckDraw className="size-3.5" />
                {t.allDone}
              </span>
            ) : (
              card.done !== null && card.total !== null && <span className="shrink-0 text-foreground tabular-nums" aria-label={t.progressLabel(card.done, card.total)}>{t.progress(card.done, card.total)}</span>
            )}
          </p>
          <Bar done={card.done ?? 0} total={card.done === null ? 0 : (card.total ?? 0)} className="mt-2" />
          <div className="relative z-10 mt-4 h-9">
            {viewer !== null && card.total !== null && (
              <Button asChild variant="outline" size="sm" className="press">
                <Link href={actionHref} prefetch={false} aria-label={`${t.action[card.action]}: ${card.next?.title ?? kind.title}`}>
                  {card.action === "unlock" && <LockKeyhole aria-hidden="true" />}
                  {t.action[card.action]}
                  {card.action !== "unlock" && <ArrowRight data-icon="inline-end" aria-hidden="true" />}
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function TierMark({ tier, t }: { tier: NonNullable<KindCard["tier"]>; t: HubStrings }) {
  if (tier.kind === "free") return <span className="text-success">· {t.tier.free}</span>;
  if (tier.kind === "pro")
    return (
      <span className="inline-flex items-center gap-1 text-primary">
        · <LockKeyhole className="size-3" aria-hidden="true" />
        {t.tier.pro}
      </span>
    );
  return <span>· {t.tier.mixed(tier.free)}</span>;
}

// Vạch tiến độ: một đoạn cho mỗi bài khi ít bài (thấy rõ từng bài đã xong), quá 40 bài thì một thanh liền.
function Bar({ done, total, className }: { done: number; total: number; className?: string }) {
  if (total > 0 && total <= 40)
    return (
      <span className={cn("flex h-1.5 gap-[2px]", className)} aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={cn("flex-1 transition-colors duration-300 motion-reduce:transition-none", index < done ? "bg-primary" : "bg-muted")} />
        ))}
      </span>
    );
  return (
    <span className={cn("block h-1.5 overflow-hidden bg-muted", className)} aria-hidden="true">
      {total > 0 && <span className="bar-grow block h-full bg-primary" style={{ width: `${(done / total) * 100}%` }} />}
    </span>
  );
}

// Mỗi loại bài một mẩu "vật liệu" của chính nó: dòng lệnh chạy test, một đoạn diff, một dòng alert, một lệnh AWS, bản
// đồ chặng MiniWallet (tô theo tiến độ). Cao cố định, chữ mono 12px, chỉ màu ngữ nghĩa (đạt / lỗi / cảnh báo).
function KindVisual({ kind, t, phases }: { kind: KindKey; t: HubStrings; phases: HubModel["phases"] }) {
  const lines: Record<Exclude<KindKey, "project">, ReactNode> = {
    code: (
      <>
        <span className="block text-foreground/80">{t.visual.run}</span>
        <span className="block text-success">{t.visual.tests}</span>
      </>
    ),
    "review-pr": (
      <>
        <span className="block text-muted-foreground">@@ TransferService.java</span>
        <span className="block bg-destructive/10 text-destructive">- if (balance &gt; amount)</span>
        <span className="block bg-success/10 text-success">+ if (balance &gt;= amount)</span>
      </>
    ),
    "incident-labs": (
      <>
        <span className="block">
          <span className="bg-warning/15 px-1 font-semibold text-warning">SEV2</span> <span className="text-foreground/80">payment-api</span>
        </span>
        <span className="block text-muted-foreground">{t.visual.alert}</span>
      </>
    ),
    "aws-labs": (
      <>
        <span className="block text-foreground/80">$ aws s3 mb s3://wallet-receipts</span>
        <span className="block text-muted-foreground">make_bucket: wallet-receipts</span>
      </>
    ),
  };
  return (
    <div aria-hidden="true" className="flex h-[5.5rem] flex-col justify-center overflow-hidden border-b border-border bg-background px-4 font-mono text-meta whitespace-nowrap">
      {kind === "project" ? (
        <>
          <span className="flex h-2 gap-1">
            {phases.map((phase) => (
              <span key={phase.id} className="relative overflow-hidden bg-muted" style={{ flexGrow: phase.total, flexBasis: 0 }}>
                <span className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${(phase.done / phase.total) * 100}%` }} />
              </span>
            ))}
          </span>
          <span className="mt-2 flex gap-1 text-muted-foreground">
            {phases.map((phase) => (
              <span key={phase.id} className="truncate" style={{ flexGrow: phase.total, flexBasis: 0 }}>
                {phase.number}
              </span>
            ))}
          </span>
        </>
      ) : (
        lines[kind]
      )}
    </div>
  );
}

function Pulse({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <span className={cn("inline-block animate-pulse bg-muted align-middle motion-reduce:animate-none", className)} style={style} aria-hidden="true" />;
}
