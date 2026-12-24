"use client";

import { Check, ExternalLink, Save, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { api, type Contribution, type SimilarItem } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./order-detail-sheet";
import { errorMessage } from "./use-resource";

const TEXT = {
  vi: {
    kinds: { QUESTION: "Câu hỏi", POST: "Bài viết", FEEDBACK: "Góp ý" },
    statuses: { PENDING: "Chờ duyệt", ACCEPTED: "Đã nhận", REJECTED: "Đã từ chối" },
    program: "Chương trình đóng góp",
    author: "Người gửi",
    credit: "Ghi công",
    anonymous: "Ẩn danh",
    terms: (version: string, at: string) => `Đồng ý điều khoản ${version} lúc ${at}`,
    context: "Bị hỏi ở đâu, khi nào",
    body: "Nội dung (Markdown)",
    answer: "Gợi ý trả lời",
    similar: "Có thể trùng",
    similarNone: "Không thấy tiêu đề nào giống.",
    similarKinds: { question: "Câu hỏi", post: "Bài viết", contribution: "Đóng góp" },
    checklist: "Kiểm trước khi nhận",
    checks: ["Đúng khung: trả lời ngắn, 3 ý phải nói, giải thích", "Không chép từ trang khác (đã tìm thử một câu trên Google)", "Không phải đầu ra AI dán nguyên", "Không trùng câu đã có", "Đúng về kỹ thuật"],
    accept: "Nhận và cộng 30 ngày Pro",
    acceptPlain: "Nhận",
    reject: "Từ chối",
    reason: "Lý do từ chối (người gửi sẽ thấy)",
    reasonRequired: "Cần ghi lý do để từ chối.",
    rewarded: "Đã cộng 30 ngày Pro và gửi email",
    slug: "Slug nội dung (sau khi đã commit Markdown)",
    slugHint: "Câu hỏi: slug của file; bài viết: slug bài.",
    save: "Lưu slug",
    saved: "Đã lưu.",
    reviewNote: "Ghi chú",
  },
  en: {
    kinds: { QUESTION: "Question", POST: "Post", FEEDBACK: "Feedback" },
    statuses: { PENDING: "Pending", ACCEPTED: "Accepted", REJECTED: "Rejected" },
    program: "Contributor program",
    author: "Author",
    credit: "Credit",
    anonymous: "Anonymous",
    terms: (version: string, at: string) => `Accepted terms ${version} at ${at}`,
    context: "Where and when asked",
    body: "Content (Markdown)",
    answer: "Suggested answer",
    similar: "Possible duplicates",
    similarNone: "No similar title found.",
    similarKinds: { question: "Question", post: "Post", contribution: "Contribution" },
    checklist: "Check before accepting",
    checks: ["Fits the format: short answer, 3 points, explanation", "Not copied from another site (searched one sentence on Google)", "Not raw AI output", "Not a duplicate of an existing question", "Technically correct"],
    accept: "Accept and add 30 days of Pro",
    acceptPlain: "Accept",
    reject: "Reject",
    reason: "Reason for rejecting (the author sees it)",
    reasonRequired: "A reason is needed to reject.",
    rewarded: "30 days of Pro added and email sent",
    slug: "Content slug (once the Markdown is committed)",
    slugHint: "Question: the file slug; post: the post slug.",
    save: "Save slug",
    saved: "Saved.",
    reviewNote: "Note",
  },
} satisfies Record<Locale, unknown>;

// Ngăn duyệt một đóng góp (Nội dung › Bình luận & đóng góp): đủ nội dung, gợi ý trùng theo tiêu đề (pg_trgm ở API),
// checklist trước khi nhận (bài trong chương trình phải tick đủ), từ chối kèm lý do, và ô slug sau khi nội dung đã vào repo.
export function ContributionReviewSheet({ locale, item, onClose, onChanged }: { locale: Locale; item: Contribution | null; onClose: () => void; onChanged: () => void }) {
  return (
    <Sheet open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[40rem]">{item && <ReviewBody key={item.id} locale={locale} item={item} onChanged={onChanged} />}</SheetContent>
    </Sheet>
  );
}

function ReviewBody({ locale, item, onChanged }: { locale: Locale; item: Contribution; onChanged: () => void }) {
  const t = TEXT[locale];
  const [similar, setSimilar] = useState<SimilarItem[] | null>(null);
  const [checks, setChecks] = useState<boolean[]>(() => t.checks.map(() => false));
  const [reason, setReason] = useState("");
  const [reasonMissing, setReasonMissing] = useState(false);
  const [slug, setSlug] = useState(item.contentSlug ?? "");
  const [isBusy, setBusy] = useState(false);
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const isPending = item.status === "PENDING";
  const canAccept = !item.program || checks.every(Boolean);

  useEffect(() => {
    if (item.type === "FEEDBACK") return;
    api<SimilarItem[]>(`/admin/contributions/${item.id}/similar`).then(setSimilar, () => setSimilar([]));
  }, [item.id, item.type]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      onChanged();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function review(status: "ACCEPTED" | "REJECTED") {
    const note = reason.trim();
    if (status === "REJECTED" && item.program && !note) return setReasonMissing(true);
    void run(() => api(`/admin/contributions/${item.id}`, { method: "PATCH", body: { status, note: note || undefined } }), t.statuses[status]);
  }

  const similarHref = (match: SimilarItem) => (match.kind === "post" ? localePath(locale, `/posts/${match.ref}/`) : match.kind === "question" && match.topic ? localePath(locale, `/interview/${match.topic}/${match.ref}/`) : undefined);

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b border-border px-5 pt-5 pb-4 pr-14">
        <p className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
          <StatusBadge status={item.status} label={t.statuses[item.status]} />
          <span>{t.kinds[item.type]}</span>
          {item.topic && <span className="font-mono">{item.topic}</span>}
          {item.level && <span>{item.level}</span>}
          <span className="uppercase">{item.locale}</span>
          {item.program && <span className="font-semibold text-primary">{t.program}</span>}
        </p>
        <SheetTitle className="mt-2 text-item">{item.title}</SheetTitle>
        <SheetDescription className="mt-1 text-meta">
          {t.author}: {item.authorName ?? "—"} {item.authorEmail && `· ${item.authorEmail}`} · {time.format(new Date(item.createdAt))}
        </SheetDescription>
      </div>

      <div className="flex flex-col gap-5 px-5 py-4">
        {item.program && (
          <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-ui">
            <dt className="text-muted-foreground">{t.credit}</dt>
            <dd className="text-foreground">{item.creditName ?? <span className="text-muted-foreground">{t.anonymous}</span>}</dd>
            {item.context && (
              <>
                <dt className="text-muted-foreground">{t.context}</dt>
                <dd className="text-foreground">{item.context}</dd>
              </>
            )}
            {item.termsVersion && item.termsAcceptedAt && <dd className="col-span-2 text-meta text-muted-foreground">{t.terms(item.termsVersion, time.format(new Date(item.termsAcceptedAt)))}</dd>}
          </dl>
        )}

        <section>
          <h3 className="text-label text-muted-foreground">{t.body}</h3>
          <pre className="mt-1.5 max-h-[22rem] overflow-auto border border-border bg-muted/40 p-3 font-mono text-meta whitespace-pre-wrap text-foreground">{item.body}</pre>
          {item.answer && (
            <>
              <h3 className="mt-3 text-label text-muted-foreground">{t.answer}</h3>
              <pre className="mt-1.5 max-h-60 overflow-auto border border-border bg-muted/40 p-3 font-mono text-meta whitespace-pre-wrap text-foreground">{item.answer}</pre>
            </>
          )}
        </section>

        {item.type !== "FEEDBACK" && (
          <section>
            <h3 className="text-label text-muted-foreground">{t.similar}</h3>
            {!similar ? (
              <div className="mt-1.5 h-10 animate-pulse bg-muted" />
            ) : similar.length === 0 ? (
              <p className="mt-1.5 text-ui text-muted-foreground">{t.similarNone}</p>
            ) : (
              <ul className="mt-1.5 divide-y divide-border border-y border-border">
                {similar.map((match) => {
                  const href = similarHref(match);
                  return (
                    <li key={`${match.kind}:${match.ref}`} className="flex items-center gap-3 py-2 text-ui">
                      <span className={cn("w-12 shrink-0 text-right font-semibold tabular-nums", match.score >= 0.6 ? "text-destructive" : "text-warning")}>{Math.round(match.score * 100)}%</span>
                      <span className="w-20 shrink-0 text-meta text-muted-foreground">{t.similarKinds[match.kind]}</span>
                      {href ? (
                        <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline">
                          <span className="truncate">{match.title}</span>
                          <ExternalLink className="size-3 shrink-0" aria-hidden />
                        </a>
                      ) : (
                        <span className="min-w-0 truncate text-foreground">{match.title}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {isPending ? (
          <section className="flex flex-col gap-3 border-t border-border pt-4">
            {item.program && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-label text-muted-foreground">{t.checklist}</legend>
                {t.checks.map((label, index) => (
                  <Label key={label} className="flex cursor-pointer items-start gap-2 text-ui font-normal">
                    <Checkbox className="mt-0.5" checked={checks[index]} onCheckedChange={(checked) => setChecks((current) => current.map((value, i) => (i === index ? checked === true : value)))} />
                    {label}
                  </Label>
                ))}
              </fieldset>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="review-reason">{t.reason}</Label>
              <Textarea id="review-reason" maxLength={2000} aria-invalid={reasonMissing} value={reason} onChange={(event) => (setReason(event.target.value), setReasonMissing(false))} className="min-h-20" />
              {reasonMissing && <p className="text-meta text-destructive">{t.reasonRequired}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={isBusy || !canAccept} onClick={() => review("ACCEPTED")}>
                <Check aria-hidden />
                {item.program ? t.accept : t.acceptPlain}
              </Button>
              <Button variant="outline" disabled={isBusy} onClick={() => review("REJECTED")}>
                <X aria-hidden />
                {t.reject}
              </Button>
            </div>
          </section>
        ) : (
          <section className="flex flex-col gap-3 border-t border-border pt-4">
            {item.reviewNote && (
              <p className="text-ui text-foreground">
                <span className="text-muted-foreground">{t.reviewNote}:</span> {item.reviewNote}
              </p>
            )}
            {item.rewardedAt && <p className="rounded-lg bg-success-bg px-3 py-2 text-ui text-success">{t.rewarded}</p>}
            {item.status === "ACCEPTED" && item.type !== "FEEDBACK" && (
              <form
                className="flex flex-col gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(() => api(`/admin/contributions/${item.id}/content-slug`, { method: "PUT", body: { slug: slug.trim() } }), t.saved);
                }}
              >
                <Label htmlFor="review-slug">{t.slug}</Label>
                <div className="flex gap-2">
                  <Input id="review-slug" value={slug} pattern="[a-z0-9\-]+(/[a-z0-9\-]+)?" maxLength={200} onChange={(event) => setSlug(event.target.value)} className="h-9 font-mono" />
                  <Button type="submit" size="sm" variant="outline" className="h-9" disabled={isBusy}>
                    <Save aria-hidden />
                    {t.save}
                  </Button>
                </div>
                <p className="text-meta text-muted-foreground">{t.slugHint}</p>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
