"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { BackLink } from "@/components/back-link";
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
import { reviewStrings } from "@/features/review-pr/strings";
import type { ReviewListItem } from "@/features/review-pr/types";
import { formatThousands } from "@/features/pro/types";
import { progressKey } from "@/features/sql-practice/attempts";
import { loadShared, readCached } from "@/lib/cached-resource";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { exerciseTabHref, type ExerciseTab, type ExerciseTabAccess } from "./exercise-tabs";
import { heroNext, kindCard, lockedByKind, lockedCount, overall, PRO_REF_PATH, type EntryPrice, type HubAccess, type HubItem, type HubPreview, type KindCard, type KindInput, type KindKey, type Viewer } from "./hub-model";
import { hubStrings, type HubStrings } from "./hub-strings";
import { KindTile } from "./kind-tile";
import { DifficultyChip } from "./list-ui";
import type { HubRowKey } from "./practice-hub-model";
import { usePracticeStatus } from "./practice-status";
import { practiceStrings } from "./strings";
import type { Difficulty } from "./types";

// Đầu trang Bài tập (13/12/2026): khối "bài tiếp theo" (tên bài, nút chính, xem trước code thật của bài) rồi một thẻ cho
// mỗi loại bài. Thẻ cũng là hàng tab (một URL mỗi loại, exercise-tabs.ts): không có thanh tab thứ hai. Khách và người
// chưa mở loại bài có cổng nào thì thẻ dẫn tới mục trên cùng trang (#practice, #miniwallet). Mọi chỗ đổi sau /api/me
// hay sau khi tải danh sách đều giữ sẵn chỗ (CLS 0): chỉ chữ trong ô đổi, ô không đổi cỡ.

export type HubCodeItem = { slug: string; title: string; access: HubAccess; difficulty: Difficulty; minutes: number };
export type HubLab = { slug: string; title: string; access: HubAccess; total: number; task: string };
// previews: "java:<slug>" / "sql:<slug>" → các dòng đầu của code mẫu (server đã bỏ bài pro_only).
// entry: giá vào cửa của Pro (gói theo ngày) cho dải mời; null khi API giá chưa trả lời (dải vẫn hiện, không ghi giá).
export type HubData = { java: HubCodeItem[]; sql: HubCodeItem[]; labs: HubLab[]; previews: Record<string, string[]>; entry?: EntryPrice | null };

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
        items: reviews.items && byOrder(reviews.items).map((item) => ({ slug: item.slug, title: item.title[locale], access: "free", track: "review-pr", href: localePath(locale, `/review-pr/${item.slug}/`), status: reviewStatus(item), difficulty: REVIEW_DIFFICULTY[item.level], minutes: item.minutes, preview: { file: `PR, ${reviewStrings(locale).files(item.files)}`, lines: [item.title[locale], "", reviewStrings(locale).lead], code: false } }) satisfies HubItem),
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
    return { viewer, cards, locked: viewer ? lockedCount(inputs, viewer) : 0, lockedKinds: viewer ? lockedByKind(inputs, viewer) : [], entry: data.entry ?? null };
  }, [viewer, phase, isHydrated, data, locale, statusOf, store.solved, store.labs, access, reviews, incidents, aws]);
}

export type HubModel = ReturnType<typeof useHubModel>;

// ——— Dải đầu trang: tên trang, một dòng số liệu, bài tiếp theo, xem trước code ———
// Đầu trang (.hub-band, globals.css) ôm tên trang, câu dẫn, một dòng chữ thường (số bài, số loại bài, số bài đã xong hay lời
// mời đăng nhập), khối bài tiếp theo và cửa sổ code của bài đó. Mọi ô đổi sau /api/me giữ sẵn cỡ: chỉ chữ trong ô đổi.

export function HubHero({ locale, model, title, lead }: { locale: Locale; model: HubModel; title: string; lead: string }) {
  const t = hubStrings(locale);
  const { viewer, cards, locked } = model;
  const isReady = viewer !== null && cards.every((card) => card.total !== null);
  const next = isReady ? heroNext(cards) : null;
  const total = isReady && viewer !== "guest" ? overall(cards) : null;
  const card = next ? cards.find((item) => item.next === next) : undefined;
  const label = !isReady || !next ? "" : next.status === "attempted" ? t.hero.started : viewer === "guest" || (total && total.done === 0) ? t.hero.first : t.hero.label;
  const action = card?.action === "continue" ? t.action.continue : t.action.start;
  const exercises = isReady ? cards.reduce((sum, item) => sum + (item.total ?? 0), 0) : null;
  return (
    <section aria-labelledby="hub-title" className="hub-band">
      <div className="mx-auto grid max-w-[104rem] gap-6 px-4 py-6 @min-[40rem]:px-8 @min-[40rem]:py-8 @min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @min-[64rem]:gap-12">
        <div className="flex min-w-0 flex-col">
          <BackLink href={localePath(locale, "/practice/")} label={getStrings(locale).web.menu.practice} />
          <h1 id="hub-title" className="text-title-sm text-balance text-foreground sm:text-title">
            {title}
          </h1>
          <p className="mt-2 max-w-prose text-lead text-muted-foreground">{lead}</p>
          {/* Hẹp: hai dòng cố định; đủ rộng: một dòng. Cao cố định ở cả hai để số về sau không đẩy gì. */}
          <p className="mt-4 flex h-11 flex-col text-desc text-foreground tabular-nums @min-[40rem]:@max-[52rem]:h-5.5 @min-[40rem]:@max-[52rem]:flex-row @min-[40rem]:@max-[52rem]:gap-x-3 @min-[72rem]:h-5.5 @min-[72rem]:flex-row @min-[72rem]:gap-x-3">
            {exercises === null ? (
              <Pulse className="mt-1 h-3.5 w-40 self-start" />
            ) : (
              <>
                <span className="truncate">{t.hero.summary(exercises, cards.length)}</span>
                {viewer === "guest" ? (
                  <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/project/"))}`} prefetch={false} className="truncate font-semibold underline underline-offset-4 decoration-border-strong hover:decoration-foreground">
                    {t.hero.guestSave}
                  </Link>
                ) : (
                  total && <span className="truncate">{t.hero.overall(total.done, total.total)}</span>
                )}
              </>
            )}
          </p>
          <div className="mt-5">
            {/* Tên bài (tối đa hai dòng) rồi một dòng chữ thường ngay dưới; khung cao cố định bằng hai dòng tên + dòng phụ. */}
            <div className="min-h-[5.25rem]">
              {/* Hết bài: tên một dòng + lời dẫn hai dòng vẫn nằm trong khung 5.25rem, để đổi loại bài không đẩy hàng tab (exercise-tabs.e2e). */}
              <h2 id="hub-next-title" className={cn("text-subhead text-balance text-foreground wrap-anywhere", isReady && !next ? "line-clamp-1" : "line-clamp-2")}>
                {isReady ? (next ? next.title : t.hero.allDone) : <Pulse className="h-6 w-4/5" />}
              </h2>
              {!isReady ? (
                <p className="mt-1 flex h-6 items-center">
                  <Pulse className="h-4 w-32" />
                </p>
              ) : next ? (
                <p className="mt-1 flex h-6 items-center gap-3 text-meta whitespace-nowrap text-muted-foreground">
                  <span className="truncate">{label}</span>
                  <span>{t.tracks[next.track]}</span>
                  {next.difficulty && <DifficultyChip difficulty={next.difficulty} label={practiceStrings(locale).difficulty[next.difficulty]} />}
                  {next.minutes ? <span className="tabular-nums">{t.minutes(next.minutes)}</span> : null}
                </p>
              ) : (
                <p className="mt-1 line-clamp-2 text-meta text-muted-foreground">{t.hero.allDoneLead}</p>
              )}
            </div>
            <div className="mt-3 flex min-h-10 flex-wrap items-center gap-x-5 gap-y-3">
              {next ? (
                <Button asChild className="press">
                  <Link href={next.href} prefetch={false}>
                    {action}
                  </Link>
                </Button>
              ) : (
                !isReady && <Pulse className="h-10 w-32" />
              )}
              {isReady && locked > 0 && (
                <Link href={localePath(locale, PRO_REF_PATH)} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-(--pro-ink) underline-offset-4 hover:underline">
                  <LockKeyhole className="size-4" aria-hidden="true" />
                  {t.hero.unlock}
                  <span className="ml-1.5 font-normal text-muted-foreground">{t.hero.locked(locked)}</span>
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

const JAVA_WORDS = /\b(public|private|protected|class|record|interface|static|final|void|return|new|if|else|for|while|import|package|throws|throw|try|catch|int|long|boolean|var|String|List|Map)\b/;
const SQL_WORDS = /\b(SELECT|FROM|WHERE|JOIN|LEFT|INNER|ON|GROUP|BY|ORDER|HAVING|LIMIT|AS|AND|OR|COUNT|SUM|WITH|DESC|ASC|DISTINCT)\b/;

// Tô từ khoá và chú thích bằng màu cú pháp của trang (--tok-*, globals.css): đủ để đọc ra là code thật.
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

// 11 dòng: vừa khung cao cố định (15.25rem) và vừa chiều cao cột chữ bên trái ở màn rộng. Từ 52rem khung code không tự quyết
// chiều cao (basis-0): nó giãn theo cột chữ, nên code về sau không làm đầu trang cao thêm và đẩy hàng tab (exercise-tabs.e2e).
const PANE_LINES = 11;

// Cửa sổ code trong đầu trang: thẻ trắng bo góc, thanh tab có tên tệp, số dòng, code mẫu thật của bài (hay vài dòng chữ của bài không phải code).
function CodePane({ label, preview, isLoading }: { label: string; preview?: HubPreview; isLoading: boolean }) {
  const words = preview?.file.endsWith(".sql") ? SQL_WORDS : JAVA_WORDS;
  return (
    <figure aria-label={label} className="flex min-w-0 flex-col self-stretch overflow-hidden rounded-3xl border border-border bg-(--band-panel) shadow-card">
      <figcaption className="flex h-10 items-stretch justify-between gap-3 border-b border-border pr-4 text-meta text-muted-foreground">
        <span className="flex min-w-0 items-center border-r border-border bg-muted px-5 font-mono text-foreground">
          <span className="truncate">{preview?.file ?? ""}</span>
        </span>
        <span className="flex shrink-0 items-center">{label}</span>
      </figcaption>
      <div className="h-36 overflow-hidden px-4 py-3 font-mono text-meta @min-[40rem]:h-[15.25rem] @min-[52rem]:h-auto @min-[52rem]:min-h-52 @min-[52rem]:flex-1 @min-[52rem]:basis-0" aria-hidden={isLoading || undefined}>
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

// ——— Ô loại bài (hàng tab) ———
// Cùng ô với trang Luyện tập và Phỏng vấn (kind-tile.tsx), bản thấp 128px để danh sách còn trong màn hình (14/12/2026: lưới
// cao đẩy danh sách xuống dưới, bấm ô mà không thấy gì đổi). Hẹp hơn 48rem: hàng cuộn ngang (snap). Câu dẫn và nút làm tiếp
// của loại đang chọn nằm ở KindPanel ngay trên danh sách.

const TAB_OF: Record<KindKey, ExerciseTab> = { code: "code", "review-pr": "review-pr", "incident-labs": "incident-labs", "aws-labs": "aws-labs", project: "project" };

// Ô của loại bài này trông như ô nào ở trang Luyện tập.
const TILE_OF: Record<KindKey, HubRowKey> = { code: "java", "review-pr": "review", "incident-labs": "incident", "aws-labs": "aws", project: "miniwallet" };

export function KindCards({ locale, model, tab, onPick }: { locale: Locale; model: HubModel; tab: ExerciseTab | null; onPick?: (tab: ExerciseTab) => void }) {
  const t = hubStrings(locale);
  return (
    <nav aria-label={t.kindsLabel}>
      <ol className="kind-row scrollbar-clean">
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
  const isDone = card.total !== null && card.total > 0 && card.done === card.total;
  return (
    <KindTile kind={TILE_OF[card.key]} data-kind={card.key} data-active={isActive || undefined}>
      <h3 className="tt-title" title={kind.title}>
        <Link href={href} scroll={href.startsWith("#") ? undefined : false} onClick={onPick} aria-current={isActive ? "page" : undefined} className="kind-link">
          {kind.title}
        </Link>
      </h3>
      {card.total === null ? (
        <p className="tt-count">
          <Pulse className="mt-2 h-6 w-16" />
        </p>
      ) : card.failed ? (
        <p className="tt-count">
          <span className="tt-unit">{t.loadError}</span>
        </p>
      ) : (
        <>
          <p className="tt-count">
            <span>
              <span className="tt-number">{card.total}</span> <span className="tt-unit">{t.unit}</span>
            </span>
          </p>
          {isDone ? (
            <p className="hub-learned">{t.allDone}</p>
          ) : card.done !== null ? (
            <p className="hub-learned" aria-label={t.progressLabel(card.done, card.total)}>
              {t.done(card.done, card.total)}
            </p>
          ) : (
            <p className="hub-learned">{card.tier && tierText(card.tier, t)}</p>
          )}
          <span className="hub-progress" data-empty={!card.done || undefined} aria-hidden="true">
            <span style={{ width: `${((card.done ?? 0) / Math.max(1, card.total)) * 100}%` }} />
          </span>
        </>
      )}
    </KindTile>
  );
}

const tierText = (tier: NonNullable<KindCard["tier"]>, t: HubStrings) => (tier.kind === "free" ? t.tier.free : tier.kind === "pro" ? t.tier.pro : t.tier.mixed(tier.free));

// Đầu danh sách của loại đang chọn: tên, một câu dẫn, nút làm tiếp (hay mở bằng Pro). Số bài và tiến độ đã ở ô phía trên.
// hasAction = false khi bài tiếp theo của loại này đã là nút chính ở đầu trang. Ô nút giữ sẵn chỗ.
export function KindPanel({ locale, card, viewer, hasAction = true }: { locale: Locale; card: KindCard; viewer: Viewer | null; hasAction?: boolean }) {
  const t = hubStrings(locale);
  const kind = t.kinds[card.key];
  const actionHref = card.action === "unlock" ? localePath(locale, PRO_REF_PATH) : (card.next?.href ?? "#");
  return (
    <div data-kind-panel={card.key} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
      <div className="min-w-0">
        <h2 className="text-subhead text-foreground">{kind.title}</h2>
        <p className="mt-0.5 text-desc text-muted-foreground">{kind.lead}</p>
      </div>
      <div className="h-10">
        {hasAction && viewer !== null && card.total !== null && (card.next || card.action === "unlock") && (
          <Button asChild variant="outline" className={cn("press", card.action === "unlock" && "text-(--pro-ink)")}>
            <Link href={actionHref} prefetch={false} aria-label={`${t.action[card.action]}: ${card.next?.title ?? kind.title}`}>
              {card.action === "unlock" && <LockKeyhole aria-hidden="true" />}
              {t.action[card.action]}
            </Link>
          </Button>
        )}
      </div>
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
      <p className={cn(box, "flex items-center gap-2 rounded-2xl border border-border bg-card px-4 text-desc text-muted-foreground")}>
        <CheckDraw className="size-4 shrink-0 text-success" />
        <span className="line-clamp-2">{viewer === "pro" ? t.strip.pro(total) : t.strip.open(total)}</span>
      </p>
    );
  const parts = lockedKinds.map((entry) => t.strip.units[entry.key](entry.count));
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")}${t.strip.and}${parts[parts.length - 1]}` : parts[0];
  const price = entry ? t.strip.price(formatThousands(entry.priceVnd), entry.days) : null;
  return (
    <Link href={localePath(locale, PRO_REF_PATH)} prefetch={false} className={cn(box, "group flex items-center gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--pro-ink)_35%,var(--border))] bg-[color-mix(in_srgb,var(--pro-ink)_8%,var(--card))] px-4 transition-colors hover:bg-[color-mix(in_srgb,var(--pro-ink)_13%,var(--card))]")}>
      <LockKeyhole className="size-4 shrink-0 text-(--pro-ink)" aria-hidden="true" />
      <span className="line-clamp-2 min-w-0 flex-1 text-desc text-foreground">
        {t.strip.offer(list)}
        {price && (
          <>
            , {t.strip.from} <span className="font-semibold whitespace-nowrap">{price}</span>
          </>
        )}
      </span>
      <span className="hidden shrink-0 text-ui font-semibold text-(--pro-ink) underline-offset-4 group-hover:underline @min-[48rem]:inline">{t.strip.cta}</span>
    </Link>
  );
}

function Pulse({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <span className={cn("inline-block animate-pulse rounded-md bg-muted align-middle motion-reduce:animate-none", className)} style={style} aria-hidden="true" />;
}
