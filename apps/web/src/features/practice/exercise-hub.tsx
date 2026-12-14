"use client";

import { ArrowRight, Cloud, CodeXml, GitPullRequest, LockKeyhole, Siren, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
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
import { formatThousands } from "@/features/pro/types";
import { progressKey } from "@/features/sql-practice/attempts";
import { loadShared, readCached } from "@/lib/cached-resource";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { exerciseTabHref, type ExerciseTab, type ExerciseTabAccess } from "./exercise-tabs";
import { heroNext, kindCard, lockedByKind, lockedCount, overall, PRO_REF_PATH, type EntryPrice, type HubAccess, type HubItem, type HubPreview, type KindCard, type KindInput, type KindKey, type Viewer } from "./hub-model";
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
// entry: giá vào cửa của Pro (gói theo ngày) cho dải mời; null khi API giá chưa trả lời (dải vẫn hiện, không ghi giá).
export type HubData = { java: HubCodeItem[]; sql: HubCodeItem[]; labs: HubLab[]; phases: HubPhase[]; previews: Record<string, string[]>; entry?: EntryPrice | null };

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
    return { viewer, cards, phases, locked: viewer ? lockedCount(inputs, viewer) : 0, lockedKinds: viewer ? lockedByKind(inputs, viewer) : [], entry: data.entry ?? null };
  }, [viewer, phase, isHydrated, data, locale, statusOf, store.solved, store.labs, access, reviews, incidents, aws]);
}

export type HubModel = ReturnType<typeof useHubModel>;

// ——— Dải đầu trang: tên trang, 3 con số, bài tiếp theo, xem trước code ———
// Từ 14/12/2026 (chủ dự án: "quá đơn giản, không có banner màu sắc"): một dải navy (.hub-band, globals.css) ôm tên trang, câu
// dẫn, 3 con số thật (số bài, số bài đã xong hay lời mời đăng nhập, số loại bài), khối bài tiếp theo và cửa sổ code tối của bài
// đó. Mọi ô đổi sau /api/me giữ sẵn cỡ: chỉ chữ trong ô đổi.

export function HubHero({ locale, model, title, lead }: { locale: Locale; model: HubModel; title: string; lead: string }) {
  const t = hubStrings(locale);
  const { viewer, cards, locked } = model;
  const isReady = viewer !== null && cards.every((card) => card.total !== null);
  const next = isReady ? heroNext(cards) : null;
  const total = isReady && viewer !== "guest" ? overall(cards) : null;
  const card = next ? cards.find((item) => item.next === next) : undefined;
  const label = !isReady ? "" : !next ? t.hero.allDone : next.status === "attempted" ? t.hero.started : viewer === "guest" || (total && total.done === 0) ? t.hero.first : t.hero.label;
  const action = card?.action === "continue" ? t.action.continue : t.action.start;
  const exercises = isReady ? cards.reduce((sum, item) => sum + (item.total ?? 0), 0) : null;
  return (
    <section aria-labelledby="hub-title" className="hub-band relative overflow-hidden">
      <div className="relative grid gap-6 p-5 @min-[40rem]:p-8 @min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @min-[64rem]:gap-10">
        <div className="flex min-w-0 flex-col">
          <h1 id="hub-title" className="text-title-sm text-balance text-foreground sm:text-title">
            {title}
          </h1>
          <p className="mt-2 max-w-prose text-lead text-muted-foreground">{lead}</p>
          <dl className="mt-6 grid grid-cols-3 border-y border-border">
            <Stat label={t.hero.stats.exercises}>{exercises === null ? <Pulse className="h-6 w-12" /> : exercises}</Stat>
            {viewer === "guest" ? (
              <Stat label={t.hero.stats.done} isLabelHidden>
                <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/project/"))}`} prefetch={false} className="line-clamp-2 text-meta font-semibold text-foreground underline underline-offset-4 decoration-border-strong hover:decoration-foreground">
                  {t.hero.guestSave}
                </Link>
              </Stat>
            ) : (
              <Stat label={t.hero.stats.done} ariaLabel={total ? t.hero.overall(total.done, total.total) : undefined}>
                {total ? (
                  <>
                    {total.done}
                    <span className="text-desc font-normal text-muted-foreground">/{total.total}</span>
                  </>
                ) : (
                  <Pulse className="h-6 w-12" />
                )}
              </Stat>
            )}
            <Stat label={t.hero.stats.kinds}>{cards.length}</Stat>
          </dl>
          <div className="mt-6">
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
            <h2 id="hub-next-title" className="mt-1 line-clamp-2 min-h-14 text-subhead text-balance text-foreground wrap-anywhere">
              {isReady ? (next ? next.title : t.hero.allDoneLead) : <Pulse className="h-6 w-4/5" />}
            </h2>
            <p className="mt-1 flex h-6 items-center gap-3 text-meta text-muted-foreground">
              {next?.difficulty && <DifficultyChip difficulty={next.difficulty} label={practiceStrings(locale).difficulty[next.difficulty]} />}
              {next?.minutes ? <span className="tabular-nums">{t.minutes(next.minutes)}</span> : null}
            </p>
            <div className="mt-4 flex min-h-10 flex-wrap items-center gap-x-5 gap-y-3">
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
                <Link href={localePath(locale, PRO_REF_PATH)} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-(--pro-ink) underline-offset-4 hover:underline">
                  <LockKeyhole className="size-4" aria-hidden="true" />
                  {t.hero.unlock}
                  <span className="font-normal text-muted-foreground">· {t.hero.locked(locked)}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
        <CodePane label={t.hero.preview} preview={next?.preview} isLoading={!isReady} />
      </div>
    </section>
  );
}

function Stat({ label, isLabelHidden, ariaLabel, children }: { label: string; isLabelHidden?: boolean; ariaLabel?: string; children: ReactNode }) {
  return (
    <div className="flex h-[4.5rem] min-w-0 flex-col justify-center gap-0.5 border-border not-first:border-l not-first:pl-3 @min-[40rem]:not-first:pl-5">
      <dt className={cn("order-last truncate text-meta text-muted-foreground", isLabelHidden && "sr-only")}>{label}</dt>
      <dd className="text-stat text-foreground tabular-nums" aria-label={ariaLabel}>
        {children}
      </dd>
    </div>
  );
}

const JAVA_WORDS = /\b(public|private|protected|class|record|interface|static|final|void|return|new|if|else|for|while|import|package|throws|throw|try|catch|int|long|boolean|var|String|List|Map)\b/;
const SQL_WORDS = /\b(SELECT|FROM|WHERE|JOIN|LEFT|INNER|ON|GROUP|BY|ORDER|HAVING|LIMIT|AS|AND|OR|COUNT|SUM|WITH|DESC|ASC|DISTINCT)\b/;

// Tô từ khoá và chú thích bằng màu cú pháp của cửa sổ tối (--tok-*, đặt trong .hub-band): đủ để đọc ra là code thật.
function Tinted({ line, words }: { line: string; words: RegExp }) {
  const comment = line.search(/\/\/|--|#/);
  const body = comment >= 0 ? line.slice(0, comment) : line;
  const parts = body.split(new RegExp(words.source, "g"));
  return (
    <>
      {parts.map((part, index) => (index % 2 === 1 ? <span key={index} className="text-(--tok-keyword)">{part}</span> : <Fragment key={index}>{part}</Fragment>))}
      {comment >= 0 && <span className="text-(--tok-comment)">{line.slice(comment)}</span>}
    </>
  );
}

const PANE_LINES = 14;

// Cửa sổ code tối trong dải: thanh tab có tên tệp, số dòng, code mẫu thật của bài (hay vài dòng chữ của bài không phải code).
function CodePane({ label, preview, isLoading }: { label: string; preview?: HubPreview; isLoading: boolean }) {
  const words = preview?.file.endsWith(".sql") ? SQL_WORDS : JAVA_WORDS;
  return (
    <figure aria-label={label} className="flex min-w-0 flex-col self-stretch border border-border bg-(--band-panel)">
      <figcaption className="flex h-10 items-stretch justify-between gap-3 border-b border-border pr-4 text-meta text-muted-foreground">
        <span className="flex min-w-0 items-center border-r border-border border-t-2 border-t-(--kind-code) bg-white/[0.04] px-4 font-mono text-foreground">
          <span className="truncate">{preview?.file ?? ""}</span>
        </span>
        <span className="flex shrink-0 items-center">{label}</span>
      </figcaption>
      <div className="h-36 overflow-hidden px-4 py-3 font-mono text-meta @min-[40rem]:h-[15.25rem] @min-[52rem]:h-auto @min-[52rem]:min-h-[15.25rem] @min-[52rem]:flex-1" aria-hidden={isLoading || undefined}>
        {isLoading || !preview ? (
          <div className="grid gap-2 pt-1">{[72, 48, 60, 36, 54].map((w) => <Pulse key={w} className="h-3" style={{ width: `${w}%` }} />)}</div>
        ) : preview.code ? (
          <ol className="grid">
            {preview.lines.slice(0, PANE_LINES).map((line, index) => (
              <li key={index} className="grid grid-cols-[2rem_minmax(0,1fr)] leading-5 whitespace-pre text-foreground/90">
                <span className="pr-3 text-right text-muted-foreground/60 tabular-nums select-none">{index + 1}</span>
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

// ——— Thẻ loại bài (hàng tab) ———
// 14/12/2026 (prod, 1288×816): lưới thẻ 2×3 cao ~900px đẩy danh sách xuống dưới màn hình, bấm thẻ mà không thấy gì đổi. Giờ
// là một hàng thẻ gọn (~100px): icon, tên, số bài, khoá Pro, vạch tiến độ; thẻ đang chọn nền ngả màu loại + viền dày màu loại.
// Hẹp hơn 48rem: hàng cuộn ngang (snap), không xuống dòng. Phần giàu (mẩu "vật liệu", câu dẫn, nút làm tiếp) nằm ở KindPanel
// ngay trên danh sách của loại đang chọn.

const TAB_OF: Record<KindKey, ExerciseTab> = { code: "code", "review-pr": "review-pr", "incident-labs": "incident-labs", "aws-labs": "aws-labs", project: "project" };

// Mỗi loại bài một màu nhấn (token --kind-*, globals.css) và một icon; thẻ đặt --kind, mọi chỗ màu của thẻ đọc từ đó.
const KIND_COLOR: Record<KindKey, string> = { code: "var(--kind-code)", "review-pr": "var(--kind-review)", "incident-labs": "var(--kind-incident)", "aws-labs": "var(--kind-aws)", project: "var(--kind-project)" };
const KIND_ICON: Record<KindKey, LucideIcon> = { code: CodeXml, "review-pr": GitPullRequest, "incident-labs": Siren, "aws-labs": Cloud, project: Wallet };
const kindStyle = (key: KindKey) => ({ "--kind": KIND_COLOR[key] }) as CSSProperties;

export function KindCards({ locale, model, tab, onPick }: { locale: Locale; model: HubModel; tab: ExerciseTab | null; onPick?: (tab: ExerciseTab) => void }) {
  const t = hubStrings(locale);
  return (
    <nav aria-label={t.kindsLabel} className="mt-4">
      <ol className="scrollbar-clean flex snap-x snap-mandatory gap-3 overflow-x-auto @min-[48rem]:grid @min-[48rem]:auto-cols-fr @min-[48rem]:grid-flow-col @min-[48rem]:overflow-visible">
        {model.cards.map((card) => (
          <KindCardView
            key={card.key}
            locale={locale}
            card={card}
            href={tab ? exerciseTabHref(locale, TAB_OF[card.key]) : card.key === "project" ? "#miniwallet" : "#practice"}
            isActive={tab === TAB_OF[card.key]}
            onPick={tab && onPick ? () => onPick(TAB_OF[card.key]) : undefined}
          />
        ))}
      </ol>
    </nav>
  );
}

export function KindCardView({ locale, card, href, isActive, onPick }: { locale: Locale; card: KindCard; href: string; isActive: boolean; onPick?: () => void }) {
  const t = hubStrings(locale);
  const kind = t.kinds[card.key];
  const Icon = KIND_ICON[card.key];
  const isDone = card.total !== null && card.total > 0 && card.done === card.total;
  return (
    <li
      data-kind={card.key}
      data-active={isActive || undefined}
      style={kindStyle(card.key)}
      className={cn(
        "kind-card lift relative flex w-[13.5rem] min-w-0 shrink-0 snap-start flex-col border @min-[48rem]:w-auto",
        isActive ? "bg-[color-mix(in_srgb,var(--kind)_10%,var(--card))] ring-2 ring-(--kind) ring-inset" : "border-border bg-card",
      )}
    >
      <span className="h-[3px] shrink-0 bg-(--kind)" aria-hidden="true" />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={cn("flex size-8 shrink-0 items-center justify-center text-(--kind)", isActive ? "bg-card" : "bg-[color-mix(in_srgb,var(--kind)_12%,transparent)]")} aria-hidden="true">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
          <h3 className="min-w-0 truncate text-ui font-semibold text-foreground" title={kind.lead}>
            <Link href={href} scroll={href.startsWith("#") ? undefined : false} onClick={onPick} aria-current={isActive ? "page" : undefined} className="outline-none after:absolute after:inset-0 hover:text-(--kind) focus-visible:after:inset-ring-2 focus-visible:after:inset-ring-ring">
              {kind.title}
            </Link>
          </h3>
        </div>
        <p className="flex h-5 items-center justify-between gap-2 text-meta text-muted-foreground">
          {card.total === null ? (
            <Pulse className="h-3.5 w-20" />
          ) : card.failed ? (
            <span className="truncate">{t.loadError}</span>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 tabular-nums">{t.count(card.total)}</span>
              {card.tier?.kind === "free" && <span className="truncate text-success">· {t.tier.free}</span>}
              {card.tier && card.tier.kind !== "free" && <ProChip label={t.tier.pro} />}
            </span>
          )}
          {isDone ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-success">
              <CheckDraw className="size-3.5" />
              <span className="sr-only">{t.allDone}</span>
            </span>
          ) : (
            card.done !== null && card.total !== null && <span className="shrink-0 font-medium text-foreground tabular-nums" aria-label={t.progressLabel(card.done, card.total)}>{t.progress(card.done, card.total)}</span>
          )}
        </p>
        <Bar done={card.done ?? 0} total={card.done === null ? 0 : (card.total ?? 0)} />
      </div>
    </li>
  );
}

// Đầu danh sách của loại đang chọn: câu dẫn, số bài / miễn phí / Pro, tiến độ, nút làm tiếp (hay mở bằng Pro) và mẩu "vật liệu"
// của loại (dòng lệnh, diff, alert, lệnh AWS, bản đồ chặng). Cao cố định theo bề ngang, không đổi cỡ khi số về.
export function KindPanel({ locale, card, viewer, phases }: { locale: Locale; card: KindCard; viewer: Viewer | null; phases: HubModel["phases"] }) {
  const t = hubStrings(locale);
  const kind = t.kinds[card.key];
  const Icon = KIND_ICON[card.key];
  const isDone = card.total !== null && card.total > 0 && card.done === card.total;
  const actionHref = card.action === "unlock" ? localePath(locale, PRO_REF_PATH) : (card.next?.href ?? "#");
  return (
    <div data-kind-panel={card.key} style={kindStyle(card.key)} className="grid border border-border border-t-[3px] border-t-(--kind) bg-card @min-[48rem]:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div className="flex min-w-0 flex-col p-4">
        <p className="flex items-center gap-2 text-item text-foreground">
          <Icon className="size-[18px] shrink-0 text-(--kind)" strokeWidth={1.75} aria-hidden="true" />
          {kind.title}
        </p>
        <p className="mt-1 line-clamp-2 text-desc text-muted-foreground">{kind.lead}</p>
        <p className="mt-3 flex h-5 items-center justify-between gap-3 text-meta text-muted-foreground">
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
            card.done !== null && card.total !== null && <span className="shrink-0 font-medium text-foreground tabular-nums" aria-label={t.progressLabel(card.done, card.total)}>{t.progress(card.done, card.total)}</span>
          )}
        </p>
        <Bar done={card.done ?? 0} total={card.done === null ? 0 : (card.total ?? 0)} className="mt-2" />
        <div className="mt-3 h-9">
          {viewer !== null && card.total !== null && (card.next || card.action === "unlock") && (
            <Button asChild variant="outline" size="sm" className={cn("press", card.action === "unlock" && "text-(--pro-ink)")}>
              <Link href={actionHref} prefetch={false} aria-label={`${t.action[card.action]}: ${card.next?.title ?? kind.title}`}>
                {card.action === "unlock" && <LockKeyhole aria-hidden="true" />}
                {t.action[card.action]}
                {card.action !== "unlock" && <ArrowRight data-icon="inline-end" aria-hidden="true" />}
              </Link>
            </Button>
          )}
        </div>
      </div>
      <KindVisual kind={card.key} t={t} phases={phases} />
    </div>
  );
}

// Nhãn khoá Pro: chip hổ phách (--pro-ink trên nền ngả 12% của nó), cùng kiểu ở thẻ và dải mời.
function ProChip({ label }: { label: string }) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 bg-[color-mix(in_srgb,var(--pro-ink)_12%,transparent)] px-1.5 font-medium text-(--pro-ink)">
      <LockKeyhole className="size-3" aria-hidden="true" />
      {label}
    </span>
  );
}

function TierMark({ tier, t }: { tier: NonNullable<KindCard["tier"]>; t: HubStrings }) {
  if (tier.kind === "free") return <span className="text-success">· {t.tier.free}</span>;
  if (tier.kind === "pro") return <ProChip label={t.tier.pro} />;
  return (
    <>
      <span className="truncate">· {t.tier.mixed(tier.free)}</span>
      <ProChip label={t.tier.pro} />
    </>
  );
}

// Vạch tiến độ màu của loại bài: một đoạn cho mỗi bài khi ít bài (thấy rõ từng bài đã xong), quá 40 bài thì một thanh liền.
function Bar({ done, total, className }: { done: number; total: number; className?: string }) {
  if (total > 0 && total <= 40)
    return (
      <span className={cn("flex h-1.5 gap-[2px]", className)} aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={cn("flex-1 transition-colors duration-300 motion-reduce:transition-none", index < done ? "bg-(--kind)" : "bg-muted")} />
        ))}
      </span>
    );
  return (
    <span className={cn("block h-1.5 overflow-hidden bg-muted", className)} aria-hidden="true">
      {total > 0 && <span className="bar-grow block h-full bg-(--kind)" style={{ width: `${(done / total) * 100}%` }} />}
    </span>
  );
}

// Mỗi loại bài một mẩu "vật liệu" của chính nó trên nền ngả màu loại (cột phải của KindPanel): dòng lệnh chạy test, một
// đoạn diff, một dòng alert, một lệnh AWS, bản đồ chặng MiniWallet (tô theo tiến độ). Cao cố định, chữ mono 12px.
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
        <span className="block bg-(--diff-del) text-(--diff-del-fg)">- if (balance &gt; amount)</span>
        <span className="block bg-(--diff-add) text-(--diff-add-fg)">+ if (balance &gt;= amount)</span>
      </>
    ),
    "incident-labs": (
      <>
        <span className="block">
          <span className="bg-(--kind) px-1 font-semibold text-card">SEV2</span> <span className="text-foreground/80">payment-api</span>
        </span>
        <span className="mt-0.5 block text-muted-foreground">{t.visual.alert}</span>
      </>
    ),
    "aws-labs": (
      <>
        <span className="block text-foreground/80">
          <span className="text-(--kind)">$</span> aws s3 mb s3://wallet-receipts
        </span>
        <span className="block text-muted-foreground">make_bucket: wallet-receipts</span>
      </>
    ),
  };
  return (
    <div aria-hidden="true" className="flex h-[5.5rem] min-w-0 flex-col justify-center overflow-hidden border-t border-border bg-[color-mix(in_srgb,var(--kind)_7%,var(--card))] px-4 font-mono text-meta whitespace-nowrap @min-[48rem]:h-auto @min-[48rem]:border-t-0 @min-[48rem]:border-l">
      {kind === "project" ? (
        <>
          <span className="flex h-2 gap-1">
            {phases.map((phase) => (
              <span key={phase.id} className="relative overflow-hidden bg-[color-mix(in_srgb,var(--kind)_16%,transparent)]" style={{ flexGrow: phase.total, flexBasis: 0 }}>
                <span className="absolute inset-y-0 left-0 bg-(--kind)" style={{ width: `${(phase.done / phase.total) * 100}%` }} />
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

// ——— Dải mời Pro dưới các thẻ ———
// Khách và thành viên chưa Pro: số bài khoá thật của từng loại + giá vào cửa (gói 7 ngày, từ /api/pro/plans) → /pro/?ref=exercises.
// Pro (hay không còn bài khoá): một dòng trung tính cùng cỡ. Ô giữ sẵn chiều cao từ khung hình đầu, không đẩy danh sách.
export function ProStrip({ locale, model }: { locale: Locale; model: HubModel }) {
  const t = hubStrings(locale);
  const { viewer, cards, lockedKinds, entry } = model;
  const isReady = viewer !== null && cards.every((card) => card.total !== null);
  const total = cards.reduce((sum, card) => sum + (card.total ?? 0), 0);
  const box = "mt-3 h-16 @min-[48rem]:h-12";
  if (!isReady) return <div className={box} aria-hidden="true" />;
  if (viewer === "pro" || !lockedKinds.length)
    return (
      <p className={cn(box, "flex items-center gap-2 border border-border bg-card px-4 text-desc text-muted-foreground")}>
        <CheckDraw className="size-4 shrink-0 text-success" />
        <span className="line-clamp-2">{viewer === "pro" ? t.strip.pro(total) : t.strip.open(total)}</span>
      </p>
    );
  const parts = lockedKinds.map((entry) => t.strip.units[entry.key](entry.count));
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")}${t.strip.and}${parts[parts.length - 1]}` : parts[0];
  const price = entry ? t.strip.price(formatThousands(entry.priceVnd), entry.days) : null;
  return (
    <Link href={localePath(locale, PRO_REF_PATH)} prefetch={false} className={cn(box, "group flex items-center gap-3 border border-[color-mix(in_srgb,var(--pro-ink)_35%,var(--border))] bg-[color-mix(in_srgb,var(--pro-ink)_8%,var(--card))] px-4 transition-colors hover:bg-[color-mix(in_srgb,var(--pro-ink)_13%,var(--card))]")}>
      <span className="flex size-7 shrink-0 items-center justify-center bg-(--pro-ink) text-card" aria-hidden="true">
        <LockKeyhole className="size-3.5" />
      </span>
      <span className="line-clamp-2 min-w-0 flex-1 text-desc text-foreground">
        {t.strip.offer(list)}
        {price && (
          <>
            , {t.strip.from} <span className="font-semibold whitespace-nowrap">{price}</span>
          </>
        )}
      </span>
      <span className="hidden shrink-0 items-center gap-1 text-ui font-semibold text-(--pro-ink) @min-[48rem]:inline-flex">
        {t.strip.cta}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
      </span>
      <ArrowRight className="size-4 shrink-0 text-(--pro-ink) @min-[48rem]:hidden" aria-hidden="true" />
    </Link>
  );
}

function Pulse({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <span className={cn("inline-block animate-pulse bg-muted align-middle motion-reduce:animate-none", className)} style={style} aria-hidden="true" />;
}
