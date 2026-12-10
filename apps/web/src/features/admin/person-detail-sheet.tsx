"use client";

import { ProTimelineLine } from "./pro-timeline-view";
import { Check, Circle, LogIn } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { canImpersonate } from "@/features/access/impersonation";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type Person, type PersonDetail } from "@/features/api/client";
import { consentStatus } from "@/features/account/marketing";
import { AvatarWithPresence } from "@/features/presence/presence-dot";
import { presenceLabel, presenceStrings } from "@/features/presence/presence-format";
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { cn } from "@/lib/utils";
import { LoadError } from "./list-states";
import { formatDay, lastActiveDay, proKind } from "./people-format";
import { peopleStrings, type PeopleStrings } from "./people-strings";
import { activityLevels, authMethods, grantState, onboardingSteps, type AuthMethod, type GrantState, type OnboardingStep } from "./person-detail-format";
import { impersonateLabel } from "./impersonate-dialog";
import { formatDate, formatVnd } from "./pro-format";
import { proStrings } from "./pro-strings";
import { pageHref } from "./sections";
import { adminStrings, roleLabel } from "./strings";
import { errorMessage } from "./use-resource";

const TEXT = {
  vi: {
    title: "Chi tiết người dùng",
    readOnly: "Chỉ xem. Mỗi lần mở được ghi vào nhật ký.",
    role: "Vai trò",
    plan: "Gói",
    source: "Nguồn",
    joined: "Tham gia",
    lastLogin: "Đăng nhập cuối",
    lastSeen: "Phiên gần nhất",
    lastImpersonated: "Lần đăng nhập hộ gần nhất",
    auth: "Đăng nhập bằng",
    authMethod: { google: "Google", github: "GitHub", password: "Mật khẩu (đã xác minh)", passwordUnverified: "Mật khẩu (chưa xác minh)" } satisfies Record<AuthMethod, string>,
    activity: "14 ngày gần đây",
    activeDays: (n: number) => `${n}/14 ngày có hoạt động`,
    onboarding: "Bắt đầu",
    steps: { answer: "Đọc một đáp án", code: "Chạy một bài code", simulation: "Thử một mô phỏng" } satisfies Record<OnboardingStep, string>,
    noOnboarding: "Không có checklist.",
    learned: "Thẻ đã học",
    due: "Thẻ đến hạn",
    exercises: "Bài code",
    solved: (n: number) => `${n} đã giải`,
    savedCount: "Đã lưu",
    interview: "Câu Pro đã xem",
    hits: (n: number) => `${n} lần`,
    code: "Bài code gần đây",
    runs: (runs: number, submits: number) => `${runs} chạy · ${submits} nộp`,
    solvedBadge: "Đã giải",
    trial: "Dùng thử Pro",
    today: "Hôm nay",
    week: "7 ngày",
    trialKinds: { ANSWER: "Đáp án", CODE: "Code", MOCK: "Phỏng vấn thử", MOCK_ANSWER: "Đáp án trong phỏng vấn thử" } as Record<string, string>,
    saved: "Đã lưu gần đây",
    boards: "Bảng cá nhân",
    boardCounts: (boards: number, cards: number) => `${boards} bảng · ${cards} thẻ`,
    boardsNote: "Chỉ số lượng, không xem nội dung.",
    funnel: "Sự kiện phễu",
    payments: "Thanh toán",
    orders: "Đơn",
    grants: "Các kỳ Pro",
    grantStates: { live: "Đang chạy", upcoming: "Chưa tới", ended: "Đã hết", revoked: "Đã thu hồi" } satisfies Record<GrantState, string>,
    grantedBy: (who: string) => `cấp bởi ${who}`,
    system: "tự động",
    order: (id: number) => `đơn #${id}`,
    requests: "Yêu cầu Pro",
    referral: "Giới thiệu",
    invitedBy: "Được mời bởi",
    manageReferrals: "Xem ở trang Giới thiệu ›",
    invites: (total: number, rewarded: number) => `Đã mời ${total} người, ${rewarded} được thưởng`,
    none: "Chưa có.",
    noSource: "Không rõ",
    never: "Chưa có",
  },
  en: {
    title: "Person details",
    readOnly: "Read-only. Every view is logged.",
    role: "Role",
    plan: "Plan",
    source: "Source",
    joined: "Joined",
    lastLogin: "Last sign-in",
    lastSeen: "Last session",
    lastImpersonated: "Last signed in as",
    auth: "Signs in with",
    authMethod: { google: "Google", github: "GitHub", password: "Password (verified)", passwordUnverified: "Password (unverified)" } satisfies Record<AuthMethod, string>,
    activity: "Last 14 days",
    activeDays: (n: number) => `Active on ${n} of 14 days`,
    onboarding: "Getting started",
    steps: { answer: "Read an answer", code: "Run an exercise", simulation: "Try a simulation" } satisfies Record<OnboardingStep, string>,
    noOnboarding: "No checklist.",
    learned: "Cards learned",
    due: "Cards due",
    exercises: "Exercises",
    solved: (n: number) => `${n} solved`,
    savedCount: "Saved",
    interview: "Pro answers viewed",
    hits: (n: number) => `${n} ${n === 1 ? "hit" : "hits"}`,
    code: "Recent exercises",
    runs: (runs: number, submits: number) => `${runs} runs · ${submits} submits`,
    solvedBadge: "Solved",
    trial: "Pro trial",
    today: "Today",
    week: "7 days",
    trialKinds: { ANSWER: "Answers", CODE: "Code", MOCK: "Mock interview", MOCK_ANSWER: "Answers in mock" } as Record<string, string>,
    saved: "Recently saved",
    boards: "Personal boards",
    boardCounts: (boards: number, cards: number) => `${boards} ${boards === 1 ? "board" : "boards"} · ${cards} ${cards === 1 ? "card" : "cards"}`,
    boardsNote: "Counts only, content stays private.",
    funnel: "Funnel events",
    payments: "Payments",
    orders: "Orders",
    grants: "Pro periods",
    grantStates: { live: "Running", upcoming: "Upcoming", ended: "Ended", revoked: "Revoked" } satisfies Record<GrantState, string>,
    grantedBy: (who: string) => `by ${who}`,
    system: "automatic",
    order: (id: number) => `order #${id}`,
    requests: "Pro requests",
    referral: "Referrals",
    invitedBy: "Invited by",
    manageReferrals: "Open in Referrals ›",
    invites: (total: number, rewarded: number) => `Invited ${total}, ${rewarded} rewarded`,
    none: "None yet.",
    noSource: "Unknown",
    never: "Never",
  },
};

type Text = (typeof TEXT)["vi"];

// Ngăn chi tiết người dùng (06/12/2026, phương án A: bấm một dòng của bảng Người dùng thì ngăn ~400px trượt ra bên phải).
// Ai mở bảng (users.read) cũng thấy phần tóm tắt từ dòng (gói, nguồn, số câu đã học, hoạt động) và các thao tác mình có quyền
// (`actions`: vai trò, Pro, khoá tài khoản). Phần chi tiết hoạt động, đơn hàng và nút đăng nhập hộ chỉ OWNER (`canDetail`), mỗi
// lần mở được ghi nhật ký ở API. Không chặn bảng (modal={false}): bấm dòng khác thì đổi người, bấm ra ngoài bảng thì đóng.
export function PersonDetailSheet({ locale, userId, person, canDetail, actorId, actions, onClose, onImpersonate }: { locale: Locale; userId: number | null; person?: Person; canDetail: boolean; actorId: number; actions?: ReactNode; onClose: () => void; onImpersonate: (person: { id: number; name?: string | null; email: string }) => void }) {
  const text = TEXT[locale];
  const people = peopleStrings(locale);
  const [state, setState] = useState<{ id: number; detail?: PersonDetail; error?: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (userId === null || !canDetail) return;
    let isCurrent = true;
    api<PersonDetail>(`/admin/people/${userId}/detail?lang=${locale}`).then(
      (detail) => isCurrent && setState({ id: userId, detail }),
      (cause: unknown) => isCurrent && setState({ id: userId, error: errorMessage(cause) }),
    );
    return () => {
      isCurrent = false;
    };
  }, [userId, locale, version, canDetail]);

  const current = canDetail && state && state.id === userId ? state : null;
  const detail = current?.detail;
  const name = detail ? detail.account.name || detail.account.email : person ? person.name || person.email : null;
  const email = detail?.account.email ?? person?.email;
  const avatar = detail?.account.avatarUrl ?? person?.avatarUrl;
  const isOnline = Boolean(detail?.account.online ?? person?.online);

  return (
    <Sheet open={userId !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[25rem]"
        // Bấm một dòng khác của bảng thì đổi người đang xem, không đóng rồi mở lại.
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-person-row]")) event.preventDefault();
        }}
      >
        <div className="flex items-center gap-3 border-b border-border px-5 pt-5 pb-4 pr-14">
          {name ? (
            <AvatarWithPresence id={userId} name={(detail ? detail.account.name : person?.name) || ""} email={detail ? detail.account.email : person?.email} src={avatar} online={isOnline} onlineLabel={presenceStrings(locale).online} className="size-10" ringClassName="ring-popover" />
          ) : (
            <Skeleton className="size-10 shrink-0" />
          )}
          <div className="min-w-0">
            <SheetTitle className="truncate text-item">{name ?? text.title}</SheetTitle>
            <SheetDescription className="truncate text-meta">{email ?? (canDetail ? text.readOnly : people.sheet.notOnPage)}</SheetDescription>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {person && !detail && <RowSummary locale={locale} person={person} />}
          {(actions || (detail && canImpersonate(actorId, detail.account))) && (
            <div className={cn("flex flex-wrap gap-2", (person || detail) && "mb-6", person && !detail && "mt-6")}>
              {actions}
              {detail && canImpersonate(actorId, detail.account) && (
                <Button size="sm" variant="outline" onClick={() => onImpersonate(detail.account)}>
                  <LogIn aria-hidden />
                  {impersonateLabel(locale)}
                </Button>
              )}
            </div>
          )}
          {canDetail ? (
            <>
              {current?.error && <LoadError locale={locale} message={current.error} onRetry={() => setVersion((value) => value + 1)} />}
              {!current && <DetailSkeleton />}
              {detail && <DetailBody locale={locale} text={text} detail={detail} />}
            </>
          ) : (
            <p className="mt-2 text-meta text-muted-foreground">{people.sheet.ownerOnly}</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// Tóm tắt từ dòng của bảng (không gọi API): ai có users.read cũng xem được.
function RowSummary({ locale, person }: { locale: Locale; person: Person }) {
  const people = peopleStrings(locale);
  const admin = adminStrings(locale);
  const active = lastActiveDay(person);
  const plan = planLine(locale, people, person.pro);
  return (
    <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2.5 text-ui">
      <Row label={people.sheet.plan}>{plan}</Row>
      <Row label={people.sheet.joined}>
        {formatDay(locale, person.createdAt)}
        {person.signupSource && <span className="text-muted-foreground"> · {people.sheet.source} <span className="font-mono text-meta">{person.signupSource}</span></span>}
      </Row>
      <Row label={people.sheet.learned}>{people.sheet.learnedValue(person.learned ?? 0)}</Row>
      <Row label={people.sheet.lastActive}>
        <PresenceText locale={locale} account={person} fallback={active ? formatDay(locale, active) : people.never} />
      </Row>
      <Row label={people.sheet.role}>
        {roleLabel(admin, person.role, person.roleName)}
        {person.status === "DISABLED" && <span className="ml-2 border border-border px-1.5 text-meta text-muted-foreground">{people.disabled}</span>}
      </Row>
      <Row label={people.sheet.email}>{consentStatus(person) === "consented" ? people.consentYes : people.consentNo}</Row>
    </dl>
  );
}

// "Pro · đến 14 thg 3, 2027 · Trả phí (cấp tay)": ngày cuối còn Pro (expiresAt - 1s, giờ VN), nguồn chính, rồi kỳ hôm nay.
function planLine(locale: Locale, people: PeopleStrings, pro: Person["pro"]) {
  if (!pro) return people.free;
  const until = pro.expiresAt ? people.proUntil(formatProLastDay(locale, pro.expiresAt, { dateStyle: "medium" })) : people.proForever;
  return `${people.pro} · ${until} · ${people.proKind[proKind(pro)]} (${people.proSource[pro.source]})`;
}

// "Đang online" (chữ xanh) hoặc "5 phút trước" theo nhịp cuối; chưa có nhịp thì fallback.
function PresenceText({ locale, account, fallback }: { locale: Locale; account: { online?: boolean; presenceAt?: string | null }; fallback: ReactNode }) {
  const label = presenceLabel(locale, account);
  if (!label) return <>{fallback}</>;
  return (
    <span className={cn(account.online && "text-success")} title={account.presenceAt ? formatDate(locale, account.presenceAt, true) : undefined}>
      {label}
    </span>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-5 w-full" />
      ))}
    </div>
  );
}

function DetailBody({ locale, text, detail }: { locale: Locale; text: Text; detail: PersonDetail }) {
  const admin = adminStrings(locale);
  const people = peopleStrings(locale);
  const { account } = detail;
  const days = activityLevels(detail.activity);
  const activeDays = days.filter((day) => day.count > 0).length;
  const plan = planLine(locale, people, account.pro);
  const sources: Record<string, string> = proStrings(locale).source;
  const methods = authMethods(account.auth);

  return (
    <div className="flex flex-col gap-7">
      <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2.5 text-ui">
        <Row label={text.role}>
          {roleLabel(admin, account.role, account.roleName ?? undefined)}
          {account.status === "DISABLED" && <span className="ml-2 border border-border px-1.5 text-meta text-muted-foreground">{people.disabled}</span>}
        </Row>
        <Row label={text.plan}>{plan}</Row>
        <Row label={text.source}>
          {account.signup ? (
            <>
              <span className="font-mono text-meta">{account.signup.source}</span>
              {account.signup.recordedAt && <span className="text-meta text-muted-foreground"> · {formatDay(locale, account.signup.recordedAt)}</span>}
            </>
          ) : (
            <span className="text-muted-foreground">{text.noSource}</span>
          )}
        </Row>
        <Row label={text.joined}>{formatDate(locale, account.createdAt)}</Row>
        <Row label={text.lastLogin}>{account.lastLoginAt ? formatDate(locale, account.lastLoginAt, true) : text.never}</Row>
        <Row label={people.sheet.lastActive}>
          <PresenceText locale={locale} account={account} fallback={text.never} />
        </Row>
        <Row label={text.lastSeen}>{account.lastSeenAt ? formatDate(locale, account.lastSeenAt, true) : text.never}</Row>
        <Row label={text.lastImpersonated}>{account.lastImpersonatedAt ? formatDate(locale, account.lastImpersonatedAt, true) : text.never}</Row>
        <Row label={text.auth}>{methods.length ? methods.map((method) => (method === "github" && account.auth.github ? `GitHub @${account.auth.github}` : text.authMethod[method])).join(", ") : "—"}</Row>
      </dl>

      <Section title={text.activity} aside={text.activeDays(activeDays)}>
        <ol className="grid grid-cols-14 gap-1" aria-label={text.activity}>
          {days.map((day) => (
            <li key={day.day} title={`${formatDay(locale, day.day)}: ${day.count}`} className={cn("h-7", ["bg-muted", "bg-primary/25", "bg-primary/55", "bg-primary"][day.level])}>
              <span className="sr-only">
                {formatDay(locale, day.day)}: {day.count}
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <div className="grid grid-cols-2 border border-border">
        <Stat label={text.learned} value={detail.interview.learnedCards} />
        <Stat label={text.due} value={detail.interview.dueCards} className="border-l border-border" />
        <Stat label={text.exercises} value={detail.code.exercises} note={text.solved(detail.code.solved)} className="border-t border-border" />
        <Stat label={text.savedCount} value={detail.saved.count} className="border-t border-l border-border" />
      </div>

      <Section title={text.onboarding}>
        {detail.onboarding ? (
          <ul className="flex flex-col gap-1.5 text-ui">
            {onboardingSteps(detail.onboarding).map(({ step, at }) => (
              <li key={step} className="flex items-center gap-2">
                {at ? <Check className="size-4 text-success" aria-hidden /> : <Circle className="size-4 text-muted-foreground" aria-hidden />}
                <span className={cn(!at && "text-muted-foreground")}>{text.steps[step]}</span>
                {at && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{formatDay(locale, at)}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{text.noOnboarding}</Empty>
        )}
      </Section>

      <Section title={text.interview}>
        <List empty={text.none} items={detail.interview.recentViews.map((view) => ({ key: `${view.day}-${view.question}`, primary: view.title || view.question, secondary: `${formatDay(locale, view.day)} · ${text.hits(view.hits)}` }))} />
      </Section>

      <Section title={text.code}>
        <List
          empty={text.none}
          items={detail.code.recent.map((item) => ({ key: item.exercise, primary: item.exercise, mono: true, secondary: `${text.runs(item.runs, item.submits)} · ${formatDay(locale, item.lastAt)}`, badge: item.solvedAt ? text.solvedBadge : undefined }))}
        />
      </Section>

      <Section title={text.trial}>
        {detail.trial.length ? (
          <table className="w-full text-ui">
            <thead>
              <tr className="text-left text-meta text-muted-foreground">
                <th className="pb-1.5 font-normal" />
                <th className="w-20 pb-1.5 text-right font-normal">{text.today}</th>
                <th className="w-20 pb-1.5 text-right font-normal">{text.week}</th>
              </tr>
            </thead>
            <tbody>
              {detail.trial.map((use) => (
                <tr key={use.kind} className="border-t border-border">
                  <td className="py-1.5">{text.trialKinds[use.kind] ?? use.kind}</td>
                  <td className="py-1.5 text-right tabular-nums">{use.today}</td>
                  <td className="py-1.5 text-right tabular-nums">{use.week}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>{text.none}</Empty>
        )}
      </Section>

      <Section title={text.saved}>
        <List empty={text.none} items={detail.saved.recent.map((item) => ({ key: `${item.type}:${item.slug}`, primary: item.title || item.slug, secondary: item.savedAt ? formatDay(locale, item.savedAt) ?? undefined : undefined }))} />
      </Section>

      <Section title={text.boards}>
        <p className="text-ui">{text.boardCounts(detail.boards.boards, detail.boards.cards)}</p>
        <p className="text-meta text-muted-foreground">{text.boardsNote}</p>
      </Section>

      <Section title={text.funnel}>
        <List empty={text.none} items={detail.funnel.map((event) => ({ key: `${event.day}-${event.event}-${event.detail}`, primary: event.detail ? `${event.event} · ${event.detail}` : event.event, mono: true, secondary: formatDate(locale, event.at, true) }))} />
      </Section>

      <Section title={text.payments}>
        <div className="flex flex-col gap-4">
          <div>
            <h4 className="mb-1.5 text-meta text-muted-foreground">{text.grants}</h4>
            <ProTimelineLine locale={locale} userId={detail.account.id} />
            <List
              empty={text.none}
              items={(detail.payments.entitlements ?? []).map((grant) => ({
                key: String(grant.id),
                primary: `${grant.plan === "MAX" ? "MAX · " : ""}${sources[grant.source] ?? grant.source} · ${formatDay(locale, grant.startsAt)} → ${grant.expiresAt ? formatProLastDay(locale, grant.expiresAt, { dateStyle: "medium" }) : people.proForever}`,
                secondary: [grant.grantedBy ? text.grantedBy(grant.grantedBy.name || grant.grantedBy.email) : text.system, grant.orderId != null && text.order(grant.orderId), grant.revokedAt && `✕ ${formatDay(locale, grant.revokedAt)}`, grant.note && `“${grant.note}”`].filter(Boolean).join(" · "),
                badge: text.grantStates[grantState(grant)],
              }))}
            />
          </div>
          <div>
            <h4 className="mb-1.5 text-meta text-muted-foreground">{text.orders}</h4>
            <List
              empty={text.none}
              items={detail.payments.orders.map((order) => ({
                key: order.code,
                primary: `${order.code} · ${order.plan} · ${formatVnd(order.amountVnd)}`,
                mono: true,
                secondary: [formatDay(locale, order.createdAt), order.confirmedAt && `✓ ${formatDay(locale, order.confirmedAt)}`, order.cancelledAt && `✕ ${formatDay(locale, order.cancelledAt)}`].filter(Boolean).join(" · "),
                badge: order.status,
              }))}
            />
          </div>
          <div>
            <h4 className="mb-1.5 text-meta text-muted-foreground">{text.requests}</h4>
            <List empty={text.none} items={detail.payments.requests.map((request) => ({ key: String(request.id), primary: `#${request.id}`, secondary: [formatDay(locale, request.createdAt), request.decidedAt && formatDay(locale, request.decidedAt)].filter(Boolean).join(" → "), badge: request.status }))} />
          </div>
          <div>
            <h4 className="mb-1.5 text-meta text-muted-foreground">{text.referral}</h4>
            {detail.payments.referral.invitedBy && (
              <p className="text-ui">
                {text.invitedBy}: {detail.payments.referral.invitedBy.name || detail.payments.referral.invitedBy.email}
                {detail.payments.referral.referralStatus && <span className="text-meta text-muted-foreground"> · {detail.payments.referral.referralStatus}</span>}
              </p>
            )}
            <p className="text-ui text-muted-foreground">{text.invites(detail.payments.referral.invites, detail.payments.referral.rewarded)}</p>
            {(detail.payments.referral.invitedBy || detail.payments.referral.invites > 0) && (
              <Link href={pageHref(locale, "referrals", { status: "all", q: detail.account.email })} className="mt-1 inline-flex min-h-6 items-center text-meta font-semibold text-primary hover:underline">
                {text.manageReferrals}
              </Link>
            )}
          </div>
        </div>
      </Section>
    </div>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{children}</dd>
    </>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-ui font-semibold text-foreground">{title}</h3>
        {aside && <span className="text-meta text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, note, className }: { label: string; value: number; note?: string; className?: string }) {
  return (
    <div className={cn("px-4 py-3", className)}>
      <p className="text-meta text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-foreground">
        {value}
        {note && <span className="ml-2 text-meta font-normal text-muted-foreground">{note}</span>}
      </p>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-ui text-muted-foreground">{children}</p>;
}

type ListItem = { key: string; primary: string; secondary?: string; badge?: string; mono?: boolean };

function List({ items, empty }: { items: ListItem[]; empty: string }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.key} className="flex items-start gap-3 border-t border-border py-2 first:border-t-0 first:pt-0">
          <div className="min-w-0 flex-1">
            <p className={cn("truncate text-ui text-foreground", item.mono && "font-mono text-meta")} title={item.primary}>
              {item.primary}
            </p>
            {item.secondary && <p className="text-meta break-words text-muted-foreground tabular-nums">{item.secondary}</p>}
          </div>
          {item.badge && <span className="shrink-0 border border-border px-1.5 text-meta text-muted-foreground">{item.badge}</span>}
        </li>
      ))}
    </ul>
  );
}
