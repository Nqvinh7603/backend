"use client";

import { Eye, Loader2, Lock, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { api, ApiError } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { audienceSources, barHeights, consentRateLabel, share, SOURCE_PERIODS, usageLevel, usageTotal, type EmailOverview, type MailAudience, type MailAutomation, type MailPreview, type MailQuota, type MailUsage, type SourcePeriod, type UsageLevel } from "./email-format";
import { emailStrings, type EmailStrings } from "./email-strings";
import { LoadError } from "./list-states";
import { has, type Actor } from "./rbac";
import { pageHref } from "./sections";
import { errorMessage, useResource } from "./use-resource";

type MailLocale = "vi" | "en";

// Màn Email (07/12/2026), từ một GET /api/admin/email. Tổng quan: hạn mức Resend hôm nay / tháng này (tính mọi email) và gửi
// hàng loạt 24 giờ, thanh chia giao dịch / tiếp thị, hổ phách từ 80%, đỏ khi chạm; người nhận email tiếp thị. Tự động: mỗi loại
// một dòng có công tắc (chỉ loại tắt được), số gửi, lỗi, xem mẫu và gửi thử. Xem: users.read hoặc newsletter.send; bật/tắt và
// gửi thử: newsletter.send (server kiểm lại).
export function EmailOverviewPanel({ locale }: { locale: Locale }) {
  const text = emailStrings(locale);
  const overview = useResource<EmailOverview>("/admin/email");
  if (overview.error && !overview.data) return <LoadError locale={locale} message={overview.error} onRetry={overview.reload} />;
  const data = overview.data;
  return (
    <div className="flex flex-col gap-10">
      {data ? <QuotaBlock locale={locale} text={text} quota={data.quota} /> : <QuotaSkeleton />}
      {data && <AudienceBlock locale={locale} text={text} audience={data.audience} />}
    </div>
  );
}

export function EmailAutomationsPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = emailStrings(locale);
  const overview = useResource<EmailOverview>("/admin/email");
  const [previewing, setPreviewing] = useState<MailAutomation | null>(null);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const canManage = has(actor, "newsletter.send");

  if (overview.error && !overview.data) return <LoadError locale={locale} message={overview.error} onRetry={overview.reload} />;
  const data = overview.data;

  async function toggle(automation: MailAutomation, enabled: boolean) {
    const name = text.automations.items[automation.key].name;
    setOverrides((previous) => ({ ...previous, [automation.key]: enabled }));
    try {
      await api(`/admin/email/automations/${automation.key}`, { method: "PUT", body: { enabled } });
      toast.success(enabled ? text.automations.turnedOn(name) : text.automations.turnedOff(name));
      overview.reload();
    } catch (cause) {
      setOverrides((previous) => ({ ...previous, [automation.key]: !enabled }));
      toast.error(errorMessage(cause));
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="email-automations">
      <p id="email-automations" className="text-ui text-muted-foreground">{text.automations.hint}</p>
      <ul className="border border-border bg-card divide-y divide-border">
        {!data && Array.from({ length: 4 }, (_, index) => <AutomationSkeleton key={index} />)}
        {data?.automations.map((automation) => (
          <AutomationRow
            key={automation.key}
            locale={locale}
            text={text}
            automation={{ ...automation, enabled: overrides[automation.key] ?? automation.enabled }}
            canManage={canManage}
            onToggle={(enabled) => toggle(automation, enabled)}
            onPreview={() => setPreviewing(automation)}
          />
        ))}
      </ul>
      {!canManage && <p className="text-meta text-muted-foreground">{text.automations.noPermission}</p>}
      {previewing && <PreviewDialog locale={locale} text={text} automation={previewing} canTest={canManage} onClose={() => setPreviewing(null)} />}
    </section>
  );
}

// --- Hạn mức

function QuotaBlock({ locale, text, quota }: { locale: Locale; text: EmailStrings; quota: MailQuota }) {
  const number = new Intl.NumberFormat(intlLocale(locale));
  return (
    <section aria-labelledby="email-quota" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="email-quota" className="text-subhead text-foreground">{text.quota.title}</h2>
        <p className="text-meta text-muted-foreground">{text.quota.provider}</p>
      </div>
      <div className="grid border border-border bg-card md:grid-cols-3 md:divide-x md:divide-border max-md:divide-y max-md:divide-border">
        <Meter text={text} number={number} label={text.quota.today} usage={quota.today} limit={quota.dailyLimit} />
        <Meter text={text} number={number} label={text.quota.month} usage={quota.month} limit={quota.monthlyLimit} />
        <Meter text={text} number={number} label={text.quota.bulk} note={text.quota.bulkNote} usage={{ transactional: 0, marketing: quota.bulkUsed }} limit={quota.bulkCap} isBulk />
      </div>
      <div className="flex flex-col gap-1.5 text-ui text-muted-foreground">
        <p className="tabular-nums">{quota.pending > 0 ? text.quota.pending(number.format(quota.pending)) : text.quota.noPending}</p>
        <p className="max-w-3xl text-pretty">
          <span className="font-semibold text-foreground">{text.quota.whenFull}: </span>
          {text.quota.whenFullBody(quota.bulkCap)}
        </p>
      </div>
    </section>
  );
}

const LEVEL_TONE: Record<UsageLevel, string> = { ok: "text-foreground", warn: "text-warning", full: "text-destructive" };

// Một ô hạn mức: số đã gửi / giới hạn, thanh hai đoạn (giao dịch navy đậm, tiếp thị navy nhạt), chú giải bằng ô vuông màu.
function Meter({ text, number, label, note, usage, limit, isBulk = false }: { text: EmailStrings; number: Intl.NumberFormat; label: string; note?: string; usage: MailUsage; limit: number; isBulk?: boolean }) {
  const used = usageTotal(usage);
  const level = usageLevel(used, limit);
  const warn = level !== "ok";
  return (
    <div className="flex flex-col gap-3 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-ui text-muted-foreground">{label}</p>
        {warn && <p className={cn("text-meta font-medium", LEVEL_TONE[level])}>{text.quota.level[level]}</p>}
      </div>
      <p className={cn("text-stat tabular-nums", LEVEL_TONE[level])}>
        {number.format(used)}
        <span className="text-ui font-normal text-muted-foreground"> / {number.format(limit)}</span>
      </p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={text.quota.of(number.format(used), number.format(limit))}
        className="flex h-2 w-full overflow-hidden bg-muted"
      >
        {warn ? (
          <span className={cn("h-full", level === "full" ? "bg-destructive" : "bg-warning")} style={{ width: `${share(used, limit)}%` }} />
        ) : (
          <>
            <span className="h-full bg-primary" style={{ width: `${share(usage.transactional, limit)}%` }} />
            <span className="h-full bg-primary/45" style={{ width: `${share(usage.marketing, Math.max(limit, used))}%` }} />
          </>
        )}
      </div>
      {isBulk ? (
        <p className="text-meta text-muted-foreground">{note}</p>
      ) : (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted-foreground tabular-nums">
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 bg-primary" />
            {text.quota.transactional} {number.format(usage.transactional)}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 bg-primary/45" />
            {text.quota.marketing} {number.format(usage.marketing)}
          </li>
        </ul>
      )}
    </div>
  );
}

function QuotaSkeleton() {
  return (
    <div aria-busy="true" className="grid border border-border bg-card md:grid-cols-3 md:divide-x md:divide-border max-md:divide-y max-md:divide-border">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex flex-col gap-3 p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-3 w-40" />
        </div>
      ))}
    </div>
  );
}

// --- Email tự động

function AutomationRow({ locale, text, automation, canManage, onToggle, onPreview }: { locale: Locale; text: EmailStrings; automation: MailAutomation; canManage: boolean; onToggle: (enabled: boolean) => void; onPreview: () => void }) {
  const item = text.automations.items[automation.key];
  const number = new Intl.NumberFormat(intlLocale(locale));
  const isOff = automation.mode === "TOGGLEABLE" && !automation.enabled;
  const switchId = `automation-${automation.key}`;
  const [isSending, setSending] = useState(false);

  async function test() {
    setSending(true);
    try {
      await sendTest(text, automation.key, locale);
    } finally {
      setSending(false);
    }
  }

  return (
    <li className="grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)_auto] lg:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className={cn("text-item", isOff ? "text-muted-foreground" : "text-foreground")}>{item.name}</h3>
          <span className={cn("inline-flex h-5 items-center px-1.5 text-tag", automation.marketing ? "bg-primary-light text-primary" : "bg-muted text-muted-foreground")}>
            {automation.marketing ? text.automations.marketing : text.automations.transactional}
          </span>
        </div>
        <p className="mt-1 text-desc text-pretty text-muted-foreground">{item.when}</p>
      </div>

      <dl className="grid grid-cols-4 gap-3 text-meta">
        <Stat label={text.automations.stats.today} value={number.format(automation.sentToday)} />
        <Stat label={text.automations.stats.week} value={number.format(automation.sent7d)} />
        <Stat label={text.automations.stats.failed} value={number.format(automation.failed7d)} tone={automation.failed7d > 0 ? "text-destructive" : undefined} />
        <Stat label={text.automations.stats.last} value={automation.lastSentAt ? shortTime(locale, automation.lastSentAt) : text.automations.never} />
      </dl>

      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        <Button variant="outline" size="sm" onClick={onPreview}>
          <Eye aria-hidden />
          {text.automations.preview}
        </Button>
        {canManage && (
          <Button variant="ghost" size="sm" disabled={isSending} onClick={test}>
            {isSending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            {text.automations.test}
          </Button>
        )}
        <div className="flex min-w-[7.5rem] items-center justify-end gap-2 lg:border-l lg:border-border lg:pl-3">
          {automation.mode === "TOGGLEABLE" && (
            <>
              <label htmlFor={switchId} className={cn("text-ui", automation.enabled ? "font-medium text-foreground" : "text-muted-foreground")}>
                {automation.enabled ? text.automations.on : text.automations.off}
              </label>
              <Switch id={switchId} checked={automation.enabled} disabled={!canManage} onCheckedChange={onToggle} aria-label={text.automations.toggle(item.name)} />
            </>
          )}
          {automation.mode === "REQUIRED" && (
            <span className="inline-flex items-center gap-1.5 text-ui text-muted-foreground" title={text.automations.requiredHint}>
              <Lock className="size-3.5" aria-hidden />
              {text.automations.required}
            </span>
          )}
          {automation.mode === "MANUAL" && (
            <Link href={pageHref(locale, "campaigns")} className="text-ui font-semibold text-primary hover:underline">
              {text.automations.openNewsletter}
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

// "07/12" (giờ Việt Nam): đủ ngắn cho ô số liệu của một dòng; giờ đầy đủ ở tooltip.
function shortTime(locale: Locale, value: string) {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value));
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 truncate text-ui font-semibold tabular-nums", tone ?? "text-foreground")}>{value}</dd>
    </div>
  );
}

function AutomationSkeleton() {
  return (
    <li aria-busy="true" className="flex flex-col gap-2 px-5 py-4">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-4 w-3/4" />
    </li>
  );
}

// Gửi thử tới chính email của quản trị đang đăng nhập (server không nhận địa chỉ khác); 429 = quá 5 lần một giờ.
async function sendTest(text: EmailStrings, key: string, locale: MailLocale) {
  try {
    const result = await api<{ to: string; subject: string }>(`/admin/email/automations/${key}/test?locale=${locale}`, { method: "POST" });
    toast.success(text.automations.testSent(result.to));
  } catch (cause) {
    toast.error(cause instanceof ApiError && cause.code === "test_send_limit" ? text.automations.testLimit : errorMessage(cause));
  }
}

// --- Xem mẫu: template thật với dữ liệu mẫu, iframe sandbox (không script), chuyển vi/en, gửi thử ngay trong hộp.
function PreviewDialog({ locale, text, automation, canTest, onClose }: { locale: Locale; text: EmailStrings; automation: MailAutomation; canTest: boolean; onClose: () => void }) {
  const [mailLocale, setMailLocale] = useState<MailLocale>(locale);
  const [isSending, setSending] = useState(false);
  const preview = usePreview(automation.key, mailLocale);
  const name = text.automations.items[automation.key].name;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-[44rem]">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-item">{text.preview.title(name)}</DialogTitle>
          <DialogDescription className="mt-1 text-ui">
            {text.preview.subject}: <span className="text-foreground">{preview.data?.subject ?? "…"}</span>
          </DialogDescription>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div role="radiogroup" aria-label={text.preview.subject} className="flex border border-border">
              {(["vi", "en"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={item === mailLocale}
                  onClick={() => setMailLocale(item)}
                  className={cn("h-8 cursor-pointer px-3 text-ui transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50", item === mailLocale ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}
                >
                  {text.preview.locale[item]}
                </button>
              ))}
            </div>
            <p className="text-meta text-muted-foreground">{text.preview.sample}</p>
          </div>
        </div>
        <div className="relative mt-4 min-h-0 flex-1 border-t border-border">
          {preview.error && <p className="p-6 text-ui text-destructive">{preview.error}</p>}
          {!preview.data && !preview.error && (
            <div className="flex h-[60vh] items-center justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}
          {preview.data && <iframe title={text.preview.title(name)} sandbox="" srcDoc={preview.data.html} className="block h-[min(70vh,720px)] w-full bg-white" />}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
          <DialogClose asChild>
            <Button variant="outline">{text.preview.close}</Button>
          </DialogClose>
          {canTest && (
            <Button
              disabled={isSending}
              onClick={async () => {
                setSending(true);
                await sendTest(text, automation.key, mailLocale);
                setSending(false);
              }}
            >
              {isSending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              {text.automations.test}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function usePreview(key: string, mailLocale: MailLocale) {
  const id = `${key}:${mailLocale}`;
  const [result, setResult] = useState<{ id: string; data?: MailPreview; error?: string } | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<MailPreview>(`/admin/email/automations/${key}/preview?locale=${mailLocale}`).then(
      (data) => !isCancelled && setResult({ id, data }),
      (cause: unknown) => !isCancelled && setResult({ id, error: errorMessage(cause) }),
    );
    return () => {
      isCancelled = true;
    };
  }, [id, key, mailLocale]);
  return result?.id === id ? result : { id, data: undefined, error: undefined };
}

// --- Người nhận email tiếp thị: ba con số, nguồn đồng ý (thanh ngang), 8 tuần (cột nhỏ, không thư viện biểu đồ).

function AudienceBlock({ locale, text, audience }: { locale: Locale; text: EmailStrings; audience: MailAudience }) {
  const number = new Intl.NumberFormat(intlLocale(locale));
  const day = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit" });
  // API cũ chỉ có nguồn toàn bộ: không hiện nút chọn khoảng.
  const hasPeriods = audience.sources30d !== undefined;
  const [period, setPeriod] = useState<SourcePeriod>(hasPeriods ? "30d" : "all");
  const sources = audienceSources(audience, period);
  const top = Math.max(1, ...sources.map((source) => source.count));
  const rate = consentRateLabel(audience, intlLocale(locale));
  const heights = barHeights(audience.weekly.map((week) => week.count));
  return (
    <section aria-labelledby="email-audience" className="flex flex-col gap-3">
      <h2 id="email-audience" className="text-subhead text-foreground">{text.audience.title}</h2>
      <div className="border border-border bg-card">
        <dl className={cn("grid border-b border-border", rate ? "gap-px bg-border sm:grid-cols-2 xl:grid-cols-4 [&>div]:bg-card" : "sm:grid-cols-3 sm:divide-x sm:divide-border max-sm:divide-y max-sm:divide-border")}>
          <Figure label={text.audience.consented} value={number.format(audience.consented)} />
          {rate && <Figure label={text.audience.rate} value={rate} hint={text.audience.rateHint(number.format(audience.active ?? 0))} />}
          <Figure label={text.audience.optedOut} value={number.format(audience.optedOut)} />
          <Figure label={text.audience.newWeek} value={`+${number.format(audience.newThisWeek)}`} />
        </dl>
        <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-border max-lg:divide-y max-lg:divide-border">
          <div className="flex flex-col gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-ui font-semibold text-foreground">{text.audience.sources}</h3>
              {hasPeriods && (
                <div role="group" aria-label={text.audience.sources} className="flex gap-1">
                  {SOURCE_PERIODS.map((each) => (
                    <Button key={each} type="button" size="sm" variant={each === period ? "default" : "outline"} aria-pressed={each === period} onClick={() => setPeriod(each)}>
                      {text.audience.periods[each]}
                    </Button>
                  ))}
                </div>
              )}
            </div>
            {sources.length === 0 ? (
              <p className="text-ui text-muted-foreground">{period === "all" ? text.audience.noSources : text.audience.noSourcesPeriod}</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {sources.map((source) => (
                  <li key={source.source} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_3rem] items-center gap-3 text-ui">
                    <span className="truncate text-nav-foreground" title={source.source}>{text.audience.sourceNames[source.source] ?? source.source}</span>
                    <span className="h-2 bg-muted">
                      <span className="block h-full bg-primary" style={{ width: `${(source.count / top) * 100}%` }} />
                    </span>
                    <span className="text-right font-semibold text-foreground tabular-nums">{number.format(source.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-col gap-3 p-5">
            <div>
              <h3 className="text-ui font-semibold text-foreground">{text.audience.trend}</h3>
              <p className="mt-0.5 text-meta text-muted-foreground">{text.audience.trendHint}</p>
            </div>
            <ol className="grid h-28 grid-cols-8 items-end gap-2" aria-label={text.audience.trend}>
              {audience.weekly.map((week, index) => {
                const label = day.format(new Date(`${week.weekStart}T00:00:00`));
                return (
                  <li key={week.weekStart} className="flex h-full flex-col items-center justify-end gap-1" aria-label={text.audience.week(label, number.format(week.count))} title={text.audience.week(label, number.format(week.count))}>
                    <span className="text-meta text-muted-foreground tabular-nums">{week.count > 0 ? number.format(week.count) : ""}</span>
                    <span className={cn("w-full", index === audience.weekly.length - 1 ? "bg-primary" : "bg-primary/45")} style={{ height: `${Math.max(heights[index], week.count > 0 ? 4 : 1)}%` }} />
                  </li>
                );
              })}
            </ol>
            <ol className="grid grid-cols-8 gap-2 text-meta text-muted-foreground tabular-nums" aria-hidden>
              {audience.weekly.map((week, index) => (
                <li key={week.weekStart} className={cn("truncate text-center", index % 2 === 0 && index !== audience.weekly.length - 1 && "max-sm:invisible")}>{day.format(new Date(`${week.weekStart}T00:00:00`))}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 p-5">
      <dt className="truncate text-ui text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-stat text-foreground tabular-nums">{value}</dd>
      {hint && <dd className="mt-0.5 truncate text-meta text-muted-foreground">{hint}</dd>}
    </div>
  );
}
