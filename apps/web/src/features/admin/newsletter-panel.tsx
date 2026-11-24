"use client";

import { CheckCircle2, Eye, Loader2, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { campaignState, canSend, deferredCount, requestBody, withStatus, type NewsletterCampaign, type NewsletterPost, type NewsletterPreview, type NewsletterSummary, type PostWithStatus } from "./newsletter";
import { adminStrings } from "./strings";
import { errorMessage, useResource } from "./use-resource";

type MailLocale = "vi" | "en";

// Tab Bản tin: bài mới nhất của web, trạng thái gửi từ Spring Boot, xem trước email thật, gửi có xác nhận, lịch sử.
// Quyền newsletter.send do server kiểm; tab chỉ hiện khi /api/me có quyền này (rbac.ts).
export function NewsletterPanel({ locale, posts }: { locale: Locale; posts: NewsletterPost[] }) {
  const text = adminStrings(locale).newsletter;
  const summary = useResource<NewsletterSummary>("/admin/newsletter/summary");
  const campaigns = useResource<NewsletterCampaign[]>("/admin/newsletter/campaigns");
  const [previewing, setPreviewing] = useState<PostWithStatus | null>(null);
  const [confirming, setConfirming] = useState<PostWithStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rows = withStatus(posts, summary.data?.announced);
  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium" });
  const timeFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  const subscribers = summary.data?.subscribers ?? 0;

  function onSent(count: number) {
    setConfirming(null);
    setError(null);
    setNotice(text.queued(count));
    summary.reload();
    campaigns.reload();
  }

  return (
    <div className="flex flex-col gap-8">
      <dl className="grid border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-border max-sm:divide-y max-sm:divide-border">
        <div className="p-5">
          <dt className="text-sm text-muted-foreground">{text.subscribers}</dt>
          <dd className="mt-1 text-[28px] leading-9 font-bold text-foreground tabular-nums">{summary.data ? subscribers : "—"}</dd>
          <dd className="mt-1 text-xs leading-5 text-muted-foreground">{text.subscribersHint}</dd>
        </div>
        <div className="p-5">
          <dt className="text-sm text-muted-foreground">{text.quota}</dt>
          <dd className="mt-1 text-[28px] leading-9 font-bold text-foreground tabular-nums">{summary.data ? text.quotaValue(summary.data.remainingToday, summary.data.dailyCap) : "—"}</dd>
          <dd className="mt-1 text-xs leading-5 text-muted-foreground">{text.quotaHint}</dd>
        </div>
      </dl>

      {notice && (
        <p role="status" className="flex items-start gap-2 bg-success-bg px-4 py-3 text-sm text-success">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          {notice}
        </p>
      )}
      {(error ?? summary.error ?? campaigns.error) && (
        <p role="alert" className="bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error ?? summary.error ?? campaigns.error}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">{text.posts}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{summary.data && subscribers === 0 ? text.noSubscribers : text.postsHint}</p>
        </div>
        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{text.post}</TableHead>
                <TableHead>{text.status}</TableHead>
                <TableHead className="pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="py-10 text-center text-sm text-muted-foreground">
                    {text.emptyPosts}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((post) => (
                <TableRow key={post.slug}>
                  <TableCell className="max-w-[36rem] pl-5 whitespace-normal">
                    <p className="text-sm font-medium text-foreground">{post.copies.vi.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{dateFormat.format(new Date(post.date))}</p>
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {post.status.kind === "sent" ? (
                      <span className="text-muted-foreground">{text.sentOn(dateFormat.format(new Date(post.status.sentAt)))}</span>
                    ) : (
                      <span className="text-foreground">{text.unsent}</span>
                    )}
                  </TableCell>
                  <TableCell className="pr-5 text-right whitespace-nowrap">
                    <div className="inline-flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setPreviewing(post)}>
                        <Eye />
                        {text.preview}
                      </Button>
                      {post.status.kind === "unsent" && (
                        <Button size="sm" disabled={!canSend(post, summary.data)} onClick={() => setConfirming(post)}>
                          <Send />
                          {text.send}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold text-foreground">{text.history}</h2>
        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{text.post}</TableHead>
                <TableHead>{text.at}</TableHead>
                <TableHead>{text.sentBy}</TableHead>
                <TableHead className="text-right">{text.recipients}</TableHead>
                <TableHead className="text-right">{text.delivered}</TableHead>
                <TableHead className="text-right">{text.waiting}</TableHead>
                <TableHead className="text-right">{text.failed}</TableHead>
                <TableHead className="pr-5">{text.status}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(campaigns.data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-sm text-muted-foreground">
                    {text.historyEmpty}
                  </TableCell>
                </TableRow>
              )}
              {(campaigns.data ?? []).map((campaign) => {
                const state = campaignState(campaign);
                return (
                  <TableRow key={campaign.id}>
                    <TableCell className="max-w-[24rem] pl-5 text-sm font-medium whitespace-normal">
                      <a href={campaign.postUrl} target="_blank" rel="noreferrer" className="hover:underline hover:underline-offset-4">
                        {campaign.title}
                      </a>
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">{timeFormat.format(new Date(campaign.createdAt))}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{campaign.sentByEmail ?? "—"}</TableCell>
                    <TableCell className="text-right text-sm tabular-nums">{campaign.recipients}</TableCell>
                    <TableCell className="text-right text-sm tabular-nums">{campaign.sent}</TableCell>
                    <TableCell className="text-right text-sm tabular-nums">{campaign.queued}</TableCell>
                    <TableCell className={cn("text-right text-sm tabular-nums", campaign.failed > 0 && "text-destructive")}>{campaign.failed}</TableCell>
                    <TableCell className="pr-5 text-sm whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className={cn("size-2 rounded-full", state === "sending" ? "bg-warning" : state === "partial" ? "bg-destructive" : "bg-success")} aria-hidden />
                        {text.state[state]}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {previewing && <PreviewDialog locale={locale} post={previewing} onClose={() => setPreviewing(null)} />}
      {confirming && summary.data && (
        <ConfirmDialog
          locale={locale}
          post={confirming}
          summary={summary.data}
          onClose={() => setConfirming(null)}
          onSent={onSent}
          onFailed={(message) => {
            setConfirming(null);
            setNotice(null);
            setError(message);
            summary.reload();
          }}
        />
      )}
    </div>
  );
}

// Email thật do Spring Boot dựng (cùng template sẽ gửi), hiện trong iframe sandbox: không chạy script, không đụng trang quản trị.
function PreviewDialog({ locale, post, onClose }: { locale: Locale; post: PostWithStatus; onClose: () => void }) {
  const text = adminStrings(locale).newsletter;
  const [mailLocale, setMailLocale] = useState<MailLocale>("vi");
  const preview = usePreview(post, mailLocale);
  const locales: MailLocale[] = post.copies.en ? ["vi", "en"] : ["vi"];

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-[44rem]">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-lg leading-7 font-semibold">{text.previewTitle}</DialogTitle>
          <DialogDescription className="mt-1 text-sm/6">
            {text.subject}: <span className="text-foreground">{preview.data?.subject ?? "…"}</span>
          </DialogDescription>
          {locales.length > 1 && (
            <div className="mt-3 flex gap-2">
              {locales.map((item) => (
                <button key={item} type="button" onClick={() => setMailLocale(item)} className={cn("h-8 cursor-pointer px-3 text-sm font-medium transition-colors", item === mailLocale ? "bg-primary-light text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
                  {text.previewLocale[item]}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="relative mt-4 min-h-0 flex-1 border-t border-border">
          {preview.error && <p className="p-6 text-sm text-destructive">{preview.error}</p>}
          {!preview.data && !preview.error && (
            <div className="flex h-[60vh] items-center justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}
          {preview.data && <iframe title={text.previewTitle} sandbox="" srcDoc={preview.data.html} className="block h-[min(70vh,720px)] w-full bg-white" />}
        </div>
        <div className="flex justify-end border-t border-border px-6 py-4">
          <DialogClose asChild>
            <Button variant="outline">{text.close}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// POST /preview cho một bài và một ngôn ngữ. setState chỉ chạy trong callback của promise (như useResource).
function usePreview(post: NewsletterPost, mailLocale: MailLocale) {
  const key = `${post.slug}:${mailLocale}`;
  const [result, setResult] = useState<{ key: string; data?: NewsletterPreview; error?: string } | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<NewsletterPreview>(`/admin/newsletter/preview?locale=${mailLocale}`, { method: "POST", body: requestBody(post) }).then(
      (data) => !isCancelled && setResult({ key, data }),
      (cause: unknown) => !isCancelled && setResult({ key, error: errorMessage(cause) }),
    );
    return () => {
      isCancelled = true;
    };
  }, [key, post, mailLocale]);
  return result?.key === key ? result : { key, data: undefined, error: undefined };
}

function ConfirmDialog({ locale, post, summary, onClose, onSent, onFailed }: { locale: Locale; post: PostWithStatus; summary: NewsletterSummary; onClose: () => void; onSent: (count: number) => void; onFailed: (message: string) => void }) {
  const text = adminStrings(locale).newsletter;
  const [isBusy, setBusy] = useState(false);
  const deferred = deferredCount(summary);

  async function send() {
    setBusy(true);
    try {
      const campaign = await api<NewsletterCampaign>("/admin/newsletter/send", { method: "POST", body: requestBody(post) });
      onSent(campaign.recipients);
    } catch (cause) {
      onFailed(cause instanceof ApiError && cause.code === "already_sent" ? text.alreadySent : errorMessage(cause));
    }
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isBusy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="text-lg leading-7 font-semibold">{text.confirmTitle}</DialogTitle>
        <DialogDescription className="text-sm/6 text-pretty">{text.confirmBody(post.copies.vi.title, summary.subscribers)}</DialogDescription>
        {deferred > 0 && <p className="bg-warning-bg px-3 py-2 text-sm text-warning">{text.confirmDeferred(deferred)}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={isBusy}>
            {text.cancel}
          </Button>
          <Button onClick={send} disabled={isBusy}>
            {isBusy ? <Loader2 className="animate-spin" /> : <Send />}
            {isBusy ? text.sending : text.confirm(summary.subscribers)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
