"use client";

import { CalendarClock, Copy, Eye, Loader2, Send, Square } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateTimePicker } from "@/components/ui/date-picker";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { campaignStrings, type CampaignStrings } from "./campaign-strings";
import { audienceForType, CAMPAIGN_TYPES, isCancellable, isEditable, isoToVnLocal, progressOf, vnLocalToIso, type AudienceCount, type CampaignAudience, type CampaignContent, type CampaignCopy, type CampaignPlan, type CampaignResults, type CampaignStatus, type CampaignType, type MailCampaign, type MailPreview, type RunningOffer } from "./email-format";
import { requestBody, withStatus, type NewsletterPost, type NewsletterSummary } from "./newsletter";
import { Row, Section } from "./person-detail-sheet";
import { FormDialog } from "./pro-dialogs";
import { errorMessage, useResource } from "./use-resource";

type Detail = { campaign: MailCampaign; results: CampaignResults };
type MailLocale = "vi" | "en";
const SIGNUP_DAYS = [7, 30, 90] as const;
const VN_TIME: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" };

// Ngăn bên phải của tab Chiến dịch. Nháp / đã hẹn giờ (và có quyền gửi): soạn — loại, tên nội bộ, nội dung vi/en (hoặc bài
// viết, hoặc ưu đãi đang chạy), người nhận với số người đếm trực tiếp, xem trước bản thật, gửi thử cho mình, lưu nháp, hẹn
// giờ (giờ Việt Nam), gửi ngay có hộp xác nhận ghi đúng số người. Còn lại: kết quả, mốc thời gian, nhân bản, dừng gửi.
export function CampaignSheet({ locale, canManage, selected, posts, onChanged, onOpen, onClose }: { locale: Locale; canManage: boolean; selected: number | "new" | null; posts: NewsletterPost[]; onChanged: () => void; onOpen: (id: number) => void; onClose: () => void }) {
  const t = campaignStrings(locale);
  const detail = useResource<Detail>(typeof selected === "number" ? `/admin/email/campaigns/${selected}` : null);
  const campaign = detail.data?.campaign.id === selected ? detail.data.campaign : undefined;
  const changed = (next?: MailCampaign) => {
    onChanged();
    if (next && next.id !== selected) onOpen(next.id);
    else detail.reload();
  };

  return (
    <Sheet open={selected !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[36rem]"
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-campaign-row], [role=dialog], [role=alertdialog], [role=listbox]")) event.preventDefault();
        }}
      >
        <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
          <SheetTitle className="text-item">{selected === "new" ? t.sheet.newTitle : typeof selected === "number" ? (campaign?.name ?? t.sheet.title(selected)) : ""}</SheetTitle>
          <SheetDescription asChild>
            <div className="flex flex-wrap items-center gap-2 text-meta">
              {campaign ? (
                <>
                  <CampaignStatusBadge status={campaign.status} label={t.statuses[campaign.status]} />
                  <span>{t.types[campaign.type]}</span>
                  <span className="text-muted-foreground">#{campaign.id}</span>
                </>
              ) : (
                <span>{selected === "new" ? t.typeHints.ANNOUNCEMENT : (detail.error ?? "…")}</span>
              )}
            </div>
          </SheetDescription>
        </div>
        {selected === "new" && <Editor key="new" locale={locale} t={t} posts={posts} canManage={canManage} onChanged={changed} />}
        {campaign && isEditable(campaign.status) && canManage && <Editor key={`${campaign.id}:${campaign.updatedAt}:${campaign.status}`} locale={locale} t={t} posts={posts} canManage={canManage} initial={campaign} onChanged={changed} />}
        {campaign && !(isEditable(campaign.status) && canManage) && detail.data && <ResultsView locale={locale} t={t} campaign={campaign} results={detail.data.results} canManage={canManage} onChanged={changed} />}
      </SheetContent>
    </Sheet>
  );
}

// --- Soạn

type Draft = { type: CampaignType; name: string; vi: CampaignCopy; en: CampaignCopy; ctaPath: string; postSlug: string; audience: CampaignAudience };

function draftOf(campaign?: MailCampaign): Draft {
  if (!campaign) return { type: "ANNOUNCEMENT", name: "", vi: {}, en: {}, ctaPath: "", postSlug: "", audience: { plan: "ALL", triedPro: false, signedUpWithinDays: null } };
  return {
    type: campaign.type,
    name: campaign.name ?? "",
    vi: campaign.content.copies.vi ?? {},
    en: campaign.content.copies.en ?? {},
    ctaPath: campaign.content.ctaPath ?? "",
    postSlug: campaign.content.post?.slug ?? "",
    audience: campaign.audience,
  };
}

function contentOf(draft: Draft, posts: NewsletterPost[]): CampaignContent {
  if (draft.type === "POST") {
    const post = posts.find((item) => item.slug === draft.postSlug);
    return { copies: {}, post: post ? requestBody(post) : null };
  }
  const clean = (copy: CampaignCopy): CampaignCopy => ({ subject: copy.subject?.trim() || null, body: copy.body?.trim() || null, ctaLabel: copy.ctaLabel?.trim() || null });
  const copies: CampaignContent["copies"] = { vi: clean(draft.vi) };
  if (draft.en.subject?.trim()) copies.en = clean(draft.en);
  return { copies, ctaPath: draft.type === "ANNOUNCEMENT" ? draft.ctaPath.trim() || null : null };
}

type Dialog = "preview" | "schedule" | "send" | "cancel" | null;

function Editor({ locale, t, posts, canManage, initial, onChanged }: { locale: Locale; t: CampaignStrings; posts: NewsletterPost[]; canManage: boolean; initial?: MailCampaign; onChanged: (next?: MailCampaign) => void }) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(initial));
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const audience = audienceForType(draft.type, draft.audience);
  const count = useAudienceCount(draft.type, audience);
  const content = contentOf(draft, posts);
  const id = initial?.id;
  const ref = `email-c${id ?? "…"}`;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const set = (patch: Partial<Draft>) => setDraft((previous) => ({ ...previous, ...patch }));

  // Lưu (tạo nháp hoặc cập nhật) rồi trả bản đã lưu; mọi nút gửi / hẹn giờ đều lưu trước.
  async function save(): Promise<MailCampaign> {
    const body = { name: draft.name.trim() || null, content, audience };
    return id ? api<MailCampaign>(`/admin/email/campaigns/${id}`, { method: "PUT", body }) : api<MailCampaign>("/admin/email/campaigns", { method: "POST", body: { ...body, type: draft.type } });
  }

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    try {
      await action();
    } catch (cause) {
      toast.error(apiMessage(t, cause));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="scrollbar-clean flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
        {!initial && (
          <Field label={t.sheet.type}>
            <div role="radiogroup" aria-label={t.sheet.type} className="grid gap-2 sm:grid-cols-3">
              {CAMPAIGN_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={draft.type === type}
                  onClick={() => set({ type })}
                  className={cn("cursor-pointer border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50", draft.type === type ? "border-primary bg-primary-light" : "border-border hover:bg-item-hover")}
                >
                  <span className={cn("block text-ui font-semibold", draft.type === type ? "text-primary" : "text-foreground")}>{t.types[type]}</span>
                </button>
              ))}
            </div>
            <p className="text-meta text-muted-foreground">{t.typeHints[draft.type]}</p>
          </Field>
        )}

        <Field label={t.sheet.name} htmlFor="campaign-name" hint={t.sheet.nameHint}>
          <Input id="campaign-name" value={draft.name} maxLength={200} placeholder={t.sheet.namePlaceholder} onChange={(event) => set({ name: event.target.value })} />
        </Field>

        {draft.type === "POST" && <PostPicker t={t} posts={posts} value={draft.postSlug} onChange={(postSlug) => set({ postSlug })} />}
        {draft.type === "OFFER" && <OfferBox locale={locale} t={t} />}
        {draft.type !== "POST" && (
          <Section title={t.sheet.content}>
            <CopyFields t={t} lang="vi" type={draft.type} copy={draft.vi} onChange={(vi) => set({ vi })} />
            <details className="border border-border">
              <summary className="cursor-pointer px-3 py-2.5 text-ui font-semibold text-foreground">{t.sheet.en}</summary>
              <div className="flex flex-col gap-4 border-t border-border px-3 py-3">
                <p className="text-meta text-muted-foreground">{t.sheet.enHint}</p>
                <CopyFields t={t} lang="en" type={draft.type} copy={draft.en} onChange={(en) => set({ en })} />
              </div>
            </details>
            {draft.type === "ANNOUNCEMENT" && (
              <Field label={t.sheet.ctaPath} htmlFor="campaign-cta" hint={t.sheet.ctaHint(ref)}>
                <Input id="campaign-cta" value={draft.ctaPath} maxLength={300} placeholder={t.sheet.ctaPathPlaceholder} onChange={(event) => set({ ctaPath: event.target.value })} />
              </Field>
            )}
          </Section>
        )}

        <Section title={t.sheet.audience}>
          <p className="text-meta text-muted-foreground">{t.sheet.audienceRule}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.sheet.plan}>
              <Select value={audience.plan} disabled={draft.type === "OFFER"} onValueChange={(plan) => set({ audience: { ...draft.audience, plan: plan as CampaignPlan } })}>
                <SelectTrigger aria-label={t.sheet.plan} className="w-full bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["ALL", "FREE", "PRO"] as const).map((plan) => (
                    <SelectItem key={plan} value={plan}>
                      {t.sheet.plans[plan]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t.sheet.signup}>
              <Select value={String(audience.signedUpWithinDays ?? "any")} onValueChange={(value) => set({ audience: { ...draft.audience, signedUpWithinDays: value === "any" ? null : Number(value) } })}>
                <SelectTrigger aria-label={t.sheet.signup} className="w-full bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">{t.sheet.signupAny}</SelectItem>
                  {SIGNUP_DAYS.map((days) => (
                    <SelectItem key={days} value={String(days)}>
                      {t.sheet.signupDays(days)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          {draft.type === "OFFER" && <p className="text-meta text-muted-foreground">{t.sheet.offerPlan}</p>}
          <div className="flex items-start gap-2">
            <Checkbox id="campaign-tried" checked={audience.triedPro} onCheckedChange={(value) => set({ audience: { ...draft.audience, triedPro: value === true } })} className="mt-0.5" />
            <Label htmlFor="campaign-tried" className="text-ui font-normal">{t.sheet.triedPro}</Label>
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id="campaign-unpaid" checked={audience.unpaidOrder === true} onCheckedChange={(value) => set({ audience: { ...draft.audience, unpaidOrder: value === true } })} className="mt-0.5" />
            <Label htmlFor="campaign-unpaid" className="text-ui font-normal">{t.sheet.unpaidOrder}</Label>
          </div>
          <div className="border border-border bg-muted/40 px-4 py-3" aria-live="polite">
            <p className="text-item text-foreground tabular-nums">{count ? t.sheet.count(number.format(count.recipients - count.overCap)) : t.sheet.counting}</p>
            {count && count.overCap > 0 && <p className="mt-1 text-meta text-muted-foreground">{t.sheet.overCap(number.format(count.overCap))}</p>}
          </div>
        </Section>

        {initial?.status === "SCHEDULED" && initial.scheduledAt && (
          <p className="flex items-center gap-2 rounded-lg bg-primary-light px-4 py-3 text-ui text-primary">
            <CalendarClock className="size-4 shrink-0" aria-hidden />
            {t.sheet.scheduled(new Intl.DateTimeFormat(intlLocale(locale), VN_TIME).format(new Date(initial.scheduledAt)))}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3">
        <Button variant="outline" size="sm" onClick={() => setDialog("preview")}>
          <Eye aria-hidden />
          {t.sheet.preview}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy !== null || !canManage} onClick={() => run("test", async () => {
          const result = await api<{ to: string }>(`/admin/email/campaigns/test?locale=${locale}`, { method: "POST", body: { id: id ?? null, type: draft.type, content } });
          toast.success(t.sheet.testSent(result.to));
        })}>
          {busy === "test" ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          {t.sheet.test}
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          {initial && isCancellable(initial.status) && (
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDialog("cancel")}>
              {t.sheet.cancel}
            </Button>
          )}
          <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => run("save", async () => {
            const saved = await save();
            toast.success(t.sheet.saved);
            onChanged(saved);
          })}>
            {busy === "save" && <Loader2 className="animate-spin" aria-hidden />}
            {t.sheet.save}
          </Button>
          {initial?.status === "SCHEDULED" ? (
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => run("unschedule", async () => onChanged(await api<MailCampaign>(`/admin/email/campaigns/${initial.id}/unschedule`, { method: "POST" })))}>
              {t.sheet.unschedule}
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => setDialog("schedule")}>
              <CalendarClock aria-hidden />
              {t.sheet.schedule}
            </Button>
          )}
          <Button size="sm" disabled={busy !== null || !count || count.recipients - count.overCap <= 0} onClick={() => setDialog("send")}>
            <Send aria-hidden />
            {t.sheet.sendNow}
          </Button>
        </div>
      </div>

      {dialog === "preview" && <PreviewDialog locale={locale} t={t} body={{ id: id ?? null, type: draft.type, content }} onClose={() => setDialog(null)} />}
      {dialog === "send" && count && (
        <FormDialog locale={locale} title={t.confirm.title} description={t.confirm.body(draft.name.trim() || content.copies.vi?.subject || t.types[draft.type], number.format(count.recipients - count.overCap))} submitLabel={t.confirm.send(number.format(count.recipients - count.overCap))} onClose={() => setDialog(null)} onSubmit={async () => {
          try {
            const saved = await save();
            onChanged(await api<MailCampaign>(`/admin/email/campaigns/${saved.id}/send`, { method: "POST" }));
          } catch (cause) {
            throw new Error(apiMessage(t, cause));
          }
        }}>
          {count.overCap > 0 && <p className="text-meta text-muted-foreground">{t.sheet.overCap(number.format(count.overCap))}</p>}
        </FormDialog>
      )}
      {dialog === "schedule" && <ScheduleDialog locale={locale} t={t} onClose={() => setDialog(null)} onSchedule={async (at) => {
        const saved = await save();
        onChanged(await api<MailCampaign>(`/admin/email/campaigns/${saved.id}/schedule`, { method: "POST", body: { at } }));
      }} />}
      {dialog === "cancel" && initial && <CancelDialog locale={locale} t={t} campaign={initial} onClose={() => setDialog(null)} onDone={onChanged} />}
    </>
  );
}

function CopyFields({ t, lang, type, copy, onChange }: { t: CampaignStrings; lang: MailLocale; type: CampaignType; copy: CampaignCopy; onChange: (copy: CampaignCopy) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Field label={t.sheet.subject} htmlFor={`campaign-subject-${lang}`}>
        <Input id={`campaign-subject-${lang}`} value={copy.subject ?? ""} maxLength={150} onChange={(event) => onChange({ ...copy, subject: event.target.value })} />
      </Field>
      <Field label={type === "OFFER" ? t.sheet.intro : t.sheet.body} htmlFor={`campaign-body-${lang}`} hint={t.sheet.bodyHint}>
        <Textarea id={`campaign-body-${lang}`} value={copy.body ?? ""} maxLength={4000} rows={type === "OFFER" ? 3 : 6} onChange={(event) => onChange({ ...copy, body: event.target.value })} />
      </Field>
      {type === "ANNOUNCEMENT" && (
        <Field label={t.sheet.ctaLabel} htmlFor={`campaign-cta-label-${lang}`}>
          <Input id={`campaign-cta-label-${lang}`} value={copy.ctaLabel ?? ""} maxLength={40} onChange={(event) => onChange({ ...copy, ctaLabel: event.target.value })} />
        </Field>
      )}
    </div>
  );
}

function PostPicker({ t, posts, value, onChange }: { t: CampaignStrings; posts: NewsletterPost[]; value: string; onChange: (slug: string) => void }) {
  const summary = useResource<NewsletterSummary>("/admin/newsletter/summary");
  const rows = withStatus(posts, summary.data?.announced).slice(0, 30);
  return (
    <Field label={t.sheet.post}>
      {rows.length === 0 ? (
        <p className="text-ui text-muted-foreground">{t.sheet.noPosts}</p>
      ) : (
        <Select value={value || undefined} onValueChange={onChange}>
          <SelectTrigger aria-label={t.sheet.post} className="w-full bg-card">
            <SelectValue placeholder={t.sheet.pickPost} />
          </SelectTrigger>
          <SelectContent>
            {rows.map((post) => (
              <SelectItem key={post.slug} value={post.slug} disabled={post.status.kind === "sent"}>
                {post.copies.vi.title}
                {post.status.kind === "sent" && <span className="text-muted-foreground"> ({t.sheet.postSent})</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
}

// Ưu đãi đang chạy, đọc từ cùng nguồn với thẻ ưu đãi ở trang Hôm nay (mã trên banner, hoặc giá ra mắt).
function OfferBox({ locale, t }: { locale: Locale; t: CampaignStrings }) {
  const offer = useResource<RunningOffer | undefined>("/admin/email/campaigns/offer");
  const vnd = new Intl.NumberFormat(intlLocale(locale), { style: "currency", currency: "VND", maximumFractionDigits: 0 });
  const day = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });
  const data = offer.data;
  return (
    <Section title={t.sheet.offer}>
      {offer.isLoading ? (
        <p className="text-ui text-muted-foreground">…</p>
      ) : !data ? (
        <p className="rounded-lg bg-warning-bg px-4 py-3 text-ui text-warning">{t.sheet.offerNone}</p>
      ) : (
        <div className="flex flex-col gap-1 border border-border px-4 py-3">
          <p className="text-item text-foreground">{t.sheet.offerPrice(data.lifetime ? t.sheet.lifetime : (data.days ?? 0) > 0 ? t.sheet.days(data.days!) : t.sheet.months(data.months), vnd.format(data.priceVnd), vnd.format(data.regularVnd))}</p>
          <p className="text-ui text-nav-foreground">{data.code ? t.sheet.offerCode(data.code) : t.sheet.offerAuto}</p>
          <p className="text-meta text-muted-foreground">{data.endsAt ? t.sheet.offerEnds(data.daysLeft ?? 0, day.format(new Date(Date.parse(data.endsAt) - 1))) : t.sheet.offerOpen}</p>
        </div>
      )}
    </Section>
  );
}

// Đếm người nhận khi loại / bộ lọc đổi (chờ 350 ms để không gọi mỗi lần gõ); setState chỉ trong callback.
function useAudienceCount(type: CampaignType, audience: CampaignAudience) {
  const key = JSON.stringify({ type, audience });
  const [result, setResult] = useState<{ key: string; count: AudienceCount } | null>(null);
  useEffect(() => {
    let isCancelled = false;
    const timer = setTimeout(() => {
      api<AudienceCount>("/admin/email/campaigns/audience", { method: "POST", body: JSON.parse(key) }).then(
        (count) => !isCancelled && setResult({ key, count }),
        () => undefined,
      );
    }, 350);
    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [key]);
  return result?.key === key ? result.count : null;
}

function ScheduleDialog({ locale, t, onClose, onSchedule }: { locale: Locale; t: CampaignStrings; onClose: () => void; onSchedule: (at: string) => Promise<void> }) {
  const [value, setValue] = useState(() => isoToVnLocal(new Date(Date.now() + 3_600_000).toISOString()));
  const at = vnLocalToIso(value);
  return (
    <FormDialog locale={locale} title={t.confirm.scheduleTitle} description={at ? t.confirm.bodyLater(new Intl.DateTimeFormat(intlLocale(locale), VN_TIME).format(new Date(at))) : t.sheet.scheduleAt} submitLabel={t.sheet.schedule} onClose={onClose} onSubmit={async () => {
      if (!at || Date.parse(at) <= Date.now()) throw new Error(t.errors.past_schedule);
      try {
        await onSchedule(at);
        toast.success(t.sheet.scheduled(new Intl.DateTimeFormat(intlLocale(locale), VN_TIME).format(new Date(at))));
      } catch (cause) {
        throw new Error(apiMessage(t, cause));
      }
    }}>
      <Field label={t.sheet.scheduleAt} htmlFor="campaign-at">
        <DateTimePicker id="campaign-at" locale={locale} value={value} isClearable={false} onChange={setValue} />
      </Field>
    </FormDialog>
  );
}

function CancelDialog({ locale, t, campaign, onClose, onDone }: { locale: Locale; t: CampaignStrings; campaign: MailCampaign; onClose: () => void; onDone: (next?: MailCampaign) => void }) {
  const isSending = campaign.status === "SENDING";
  return (
    <FormDialog locale={locale} title={isSending ? t.sheet.stop : t.sheet.cancel} description={t.confirm.cancelBody} submitLabel={isSending ? t.sheet.stop : t.sheet.cancel} isDestructive onClose={onClose} onSubmit={async () => {
      try {
        onDone(await api<MailCampaign>(`/admin/email/campaigns/${campaign.id}/cancel`, { method: "POST" }));
        toast.success(t.sheet.cancelled);
      } catch (cause) {
        throw new Error(apiMessage(t, cause));
      }
    }}>
      {null}
    </FormDialog>
  );
}

function PreviewDialog({ locale, t, body, onClose }: { locale: Locale; t: CampaignStrings; body: { id: number | null; type: CampaignType; content: CampaignContent }; onClose: () => void }) {
  const [mailLocale, setMailLocale] = useState<MailLocale>(locale);
  const key = `${mailLocale}:${JSON.stringify(body)}`;
  const [result, setResult] = useState<{ key: string; data?: MailPreview; error?: string } | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<MailPreview>(`/admin/email/campaigns/preview?locale=${mailLocale}`, { method: "POST", body }).then(
      (data) => !isCancelled && setResult({ key, data }),
      (cause: unknown) => !isCancelled && setResult({ key, error: apiMessage(t, cause) }),
    );
    return () => {
      isCancelled = true;
    };
    // body is part of key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const preview = result?.key === key ? result : null;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-[44rem]">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-item">{t.preview.title}</DialogTitle>
          <DialogDescription className="mt-1 text-ui">
            {t.preview.subject}: <span className="text-foreground">{preview?.data?.subject ?? "…"}</span>
          </DialogDescription>
          <div role="radiogroup" aria-label={t.preview.title} className="mt-3 inline-flex border border-border">
            {(["vi", "en"] as const).map((item) => (
              <button key={item} type="button" role="radio" aria-checked={item === mailLocale} onClick={() => setMailLocale(item)} className={cn("h-8 cursor-pointer px-3 text-ui transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50", item === mailLocale ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
                {t.preview.locale[item]}
              </button>
            ))}
          </div>
        </div>
        <div className="relative mt-4 min-h-0 flex-1 border-t border-border">
          {preview?.error && <p className="p-6 text-ui text-destructive">{preview.error}</p>}
          {!preview && (
            <div className="flex h-[60vh] items-center justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}
          {preview?.data && <iframe title={t.preview.title} sandbox="" srcDoc={preview.data.html} className="block h-[min(70vh,720px)] w-full bg-white" />}
        </div>
        <div className="flex justify-end border-t border-border px-6 py-4">
          <DialogClose asChild>
            <Button variant="outline">{t.preview.close}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// --- Kết quả

function ResultsView({ locale, t, campaign, results, canManage, onChanged }: { locale: Locale; t: CampaignStrings; campaign: MailCampaign; results: CampaignResults; canManage: boolean; onChanged: (next?: MailCampaign) => void }) {
  const [dialog, setDialog] = useState<"cancel" | "preview" | null>(null);
  const [isBusy, setBusy] = useState(false);
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), VN_TIME);
  const started = campaign.status !== "DRAFT" && campaign.status !== "SCHEDULED";
  const stats: [string, number, string?][] = [
    [t.sheet.stats.recipients, campaign.recipients],
    [t.sheet.stats.sent, campaign.sent],
    [t.sheet.stats.pending, campaign.pending],
    [t.sheet.stats.failed, campaign.failed, campaign.failed > 0 ? "text-destructive" : undefined],
    [t.sheet.stats.clicks, results.clicks],
    [t.sheet.stats.signups, results.signups],
    [t.sheet.stats.unsubscribes, results.unsubscribes],
    [t.sheet.stats.paid, results.paidOrders, results.paidOrders > 0 ? "text-success" : undefined],
  ];
  const moments: [string, string | null | undefined][] = [
    [t.sheet.moments.created, campaign.createdAt],
    [t.sheet.moments.scheduled, campaign.status === "SCHEDULED" ? campaign.scheduledAt : null],
    [t.sheet.moments.started, campaign.startedAt],
    [t.sheet.moments.finished, campaign.finishedAt],
    [t.sheet.moments.cancelled, campaign.cancelledAt],
  ];
  return (
    <>
      <div className="scrollbar-clean flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
        {campaign.note && <p className="rounded-lg bg-warning-bg px-4 py-3 text-ui text-warning">{t.notes[campaign.note] ?? campaign.note}</p>}
        {started && (
          <Section title={t.sheet.results}>
            {campaign.status === "SENDING" && (
              <div className="flex flex-col gap-1.5">
                <span className="block h-2 w-full bg-muted" aria-hidden>
                  <span className="block h-full bg-primary" style={{ width: `${progressOf(campaign)}%` }} />
                </span>
                <p className="text-meta text-muted-foreground">{t.sheet.throttled}</p>
              </div>
            )}
            <dl className="grid grid-cols-2 border border-border sm:grid-cols-4">
              {stats.map(([label, value, tone], index) => (
                <div key={label} className={cn("min-w-0 px-3 py-3", index % 4 !== 0 && "sm:border-l sm:border-border", index % 2 === 1 && "max-sm:border-l max-sm:border-border", index >= 2 && "max-sm:border-t max-sm:border-border", index >= 4 && "sm:border-t sm:border-border")}>
                  <dt className="truncate text-meta text-muted-foreground">{label}</dt>
                  <dd className={cn("mt-0.5 text-subhead font-bold tabular-nums", tone ?? "text-foreground")}>{number.format(value)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-meta text-pretty text-muted-foreground">{t.sheet.resultsNote}</p>
          </Section>
        )}
        {results.failures.length > 0 && (
          <Section title={t.sheet.failures}>
            <ul className="flex flex-col gap-1.5">
              {results.failures.map((failure) => (
                <li key={failure.error} className="flex items-start justify-between gap-3 text-meta">
                  <span className="min-w-0 font-mono break-words text-destructive">{failure.error}</span>
                  <span className="shrink-0 font-semibold text-foreground tabular-nums">{number.format(failure.count)}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Section title={t.sheet.timeline}>
          <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2.5 text-ui">
            {moments.filter(([, at]) => Boolean(at)).map(([label, at]) => (
              <Row key={label} label={label}>
                <span className="tabular-nums">{time.format(new Date(at!))}</span>
                {label === t.sheet.moments.created && campaign.createdByEmail && <span className="block text-meta text-muted-foreground">{t.sheet.by(campaign.createdByEmail)}</span>}
              </Row>
            ))}
          </dl>
        </Section>
        <Section title={t.sheet.content}>
          <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2.5 text-ui">
            <Row label={t.sheet.subject}>{campaign.title || "—"}</Row>
            <Row label={t.sheet.audience}>{audienceLabel(t, campaign.audience)}</Row>
          </dl>
          {(campaign.content.post || Object.keys(campaign.content.copies).length > 0) && (
            <Button variant="outline" size="sm" className="w-fit" onClick={() => setDialog("preview")}>
              <Eye aria-hidden />
              {t.sheet.preview}
            </Button>
          )}
        </Section>
        {!canManage && <p className="text-meta text-muted-foreground">{t.sheet.readOnly}</p>}
      </div>
      {canManage && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
          {isCancellable(campaign.status) && (
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDialog("cancel")}>
              <Square aria-hidden />
              {campaign.status === "SENDING" ? t.sheet.stop : t.sheet.cancel}
            </Button>
          )}
          <Button variant="outline" size="sm" disabled={isBusy} onClick={async () => {
            setBusy(true);
            try {
              const copy = await api<MailCampaign>(`/admin/email/campaigns/${campaign.id}/duplicate`, { method: "POST" });
              toast.success(t.sheet.duplicated);
              onChanged(copy);
            } catch (cause) {
              toast.error(apiMessage(t, cause));
            } finally {
              setBusy(false);
            }
          }}>
            <Copy aria-hidden />
            {t.sheet.duplicate}
          </Button>
        </div>
      )}
      {dialog === "cancel" && <CancelDialog locale={locale} t={t} campaign={campaign} onClose={() => setDialog(null)} onDone={onChanged} />}
      {dialog === "preview" && <PreviewDialog locale={locale} t={t} body={{ id: campaign.id, type: campaign.type, content: campaign.content }} onClose={() => setDialog(null)} />}
    </>
  );
}

function audienceLabel(t: CampaignStrings, audience: CampaignAudience) {
  const parts = [t.sheet.plans[audience.plan]];
  if (audience.signedUpWithinDays) parts.push(t.sheet.signupDays(audience.signedUpWithinDays));
  if (audience.triedPro) parts.push(t.sheet.triedPro);
  if (audience.unpaidOrder) parts.push(t.sheet.unpaidOrder);
  return parts.join("; ");
}

function apiMessage(t: CampaignStrings, cause: unknown) {
  if (cause instanceof ApiError && cause.code === "test_send_limit") return t.sheet.testLimit;
  if (cause instanceof ApiError && cause.code && t.errors[cause.code]) return t.errors[cause.code];
  return errorMessage(cause);
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor} className="text-ui font-medium text-foreground">{label}</Label>
      {children}
      {hint && <p className="text-meta text-muted-foreground">{hint}</p>}
    </div>
  );
}

// Nháp xám, hẹn giờ xanh dương, đang gửi hổ phách, đã gửi xanh, huỷ đỏ nhạt: cùng khuôn nhãn của các bảng quản trị khác.
export function CampaignStatusBadge({ status, label }: { status: CampaignStatus; label: string }) {
  const tone = status === "SENT" ? "bg-success-bg text-success" : status === "SCHEDULED" ? "bg-primary-light text-primary" : status === "SENDING" ? "bg-warning-bg text-warning" : status === "CANCELLED" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={cn("inline-flex h-6 items-center px-2 text-meta font-medium whitespace-nowrap", tone)}>{label}</span>;
}
