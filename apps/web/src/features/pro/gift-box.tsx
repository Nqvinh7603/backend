"use client";

import { CheckCircle2, Gift } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ApiError, api } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { cn } from "@/lib/utils";
import { GIFT_CODE_MAX, giftError, giftFromSearch, giftProgress, isFreshUnlock, isGiftCode, normalizeGiftCode, type GiftError, type GiftRedemption } from "./gift";
import { giftStrings } from "./gift-strings";

// ?gift= đọc ngay khi khởi tạo: lần vẽ đầu (cả trên server) là rỗng vì chưa có câu trả lời của API, nên không lệch.
function prefilledGift() {
  return typeof window === "undefined" ? "" : giftFromSearch(window.location.search);
}

// Ô mã tặng Pro ở đầu /me/pro (08/12/2026). Không có mã: một dòng link "Có mã tặng Pro?" (mở ra ô nhập). Link bài đăng
// /me/pro/?gift=THREADS20 điền sẵn và mở ô. Đổi mã xong: mã cần học thêm thì hiện thẻ tiến độ "Học thêm X câu hoặc bài…"
// (API đếm việc học server tự ghi sau lúc nhập mã, Pro tự mở ở server); mã mở ngay hay đã đủ câu thì hiện thẻ đã mở; giữ chỗ quá
// 7 ngày thì báo hết hạn giữ chỗ. Mở trang là API tự kiểm lại, nên quay lại sau khi học thấy ngay kết quả.
export function ProGiftBox({ locale }: { locale: Locale }) {
  const t = giftStrings(locale);
  const [gift, setGift] = useState<GiftRedemption | null | undefined>(undefined);
  // Thẻ "đã mở" chỉ hiện trong tuần đầu sau khi mở (isFreshUnlock); sau đó ô quay về dòng "Có mã tặng Pro?".
  const [isFresh, setFresh] = useState(false);
  const [input, setInput] = useState(prefilledGift);
  const [isOpen, setOpen] = useState(() => Boolean(prefilledGift()));
  const [state, setState] = useState<{ isBusy: boolean; error?: GiftError }>({ isBusy: false });

  useEffect(() => {
    let isCancelled = false;
    api<GiftRedemption | undefined>("/pro/gift")
      .then((value) => {
        if (isCancelled) return;
        setGift(value ?? null);
        setFresh(value ? isFreshUnlock(value, Date.now()) : false);
      })
      .catch(() => !isCancelled && setGift(null));
    return () => {
      isCancelled = true;
    };
  }, []);

  async function redeem() {
    const code = normalizeGiftCode(input);
    if (!isGiftCode(code)) {
      setState({ isBusy: false, error: "notFound" });
      return;
    }
    setState({ isBusy: true });
    try {
      const result = await api<GiftRedemption>("/pro/gift", { method: "POST", body: { code } });
      setGift(result);
      setFresh(isFreshUnlock(result, Date.now()));
      setOpen(false);
      setState({ isBusy: false });
    } catch (cause) {
      setState({ isBusy: false, error: giftError(cause instanceof ApiError ? cause.code : undefined) });
    }
  }

  // Chưa biết mã tặng: giữ đúng chỗ của dòng "Có mã tặng Pro?" (ẩn, không bấm được) để khối chọn gói không bị đẩy xuống.
  if (gift === undefined)
    return (
      <div className="invisible mb-6" aria-hidden="true">
        <OpenLink label={t.open} onOpen={() => {}} />
      </div>
    );
  const form = <GiftForm locale={locale} value={input} error={state.error} isBusy={state.isBusy} onChange={setInput} onSubmit={() => void redeem()} />;

  if (gift?.status === "reserved") return <ReservedCard locale={locale} gift={gift} />;
  if (gift?.status === "unlocked" && isFresh) {
    return (
      <section aria-live="polite" className="mb-6 flex gap-3 border border-border bg-card p-5 sm:p-6">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
        <div>
          <h2 className="text-item text-foreground">{t.unlockedTitle(gift.days)}</h2>
          <p className="mt-1 text-ui text-muted-foreground">{t.unlockedBody(gift.code, gift.proUntil ? formatProLastDay(locale, gift.proUntil) : null)}</p>
        </div>
      </section>
    );
  }
  if (gift?.status === "expired" && !isOpen) {
    return (
      <section className="mb-6 border border-border bg-card p-5 sm:p-6">
        <h2 className="text-item text-foreground">{gift.closedEarly ? t.closedTitle : t.expiredTitle}</h2>
        <p className="mt-1 text-ui text-muted-foreground">{gift.closedEarly ? t.closedBody(gift.code) : t.expiredBody(gift.code)}</p>
        <OpenLink label={t.another} onOpen={() => setOpen(true)} />
      </section>
    );
  }
  if (isOpen) return <section className="mb-6 border border-border bg-card p-5 sm:p-6">{form}</section>;
  return (
    <div className="mb-6">
      <OpenLink label={t.open} onOpen={() => setOpen(true)} />
    </div>
  );
}

function OpenLink({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="mt-1 inline-flex cursor-pointer items-center gap-2 text-ui font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:underline">
      <Gift className="size-4" aria-hidden="true" />
      {label}
    </button>
  );
}

function GiftForm({ locale, value, error, isBusy, onChange, onSubmit }: { locale: Locale; value: string; error?: GiftError; isBusy: boolean; onChange: (value: string) => void; onSubmit: () => void }) {
  const t = giftStrings(locale);
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label htmlFor="pro-gift" className="text-ui font-medium text-foreground">
        {t.label}
      </label>
      <div className="flex max-w-md gap-2">
        <Input id="pro-gift" value={value} placeholder={t.placeholder} autoComplete="off" spellCheck={false} maxLength={GIFT_CODE_MAX + 10} aria-invalid={Boolean(error)} aria-describedby="pro-gift-status" onChange={(event) => onChange(event.target.value.toUpperCase())} className="h-11 bg-background font-mono tracking-wide uppercase md:h-10" />
        <Button type="submit" className="h-11 md:h-10" disabled={isBusy || !value.trim()}>
          {isBusy ? t.busy : t.submit}
        </Button>
      </div>
      <p id="pro-gift-status" role={error ? "alert" : "status"} className={cn("text-meta", error ? "text-destructive" : "text-muted-foreground")}>
        {error ? t.errors[error] : t.hint}
      </p>
    </form>
  );
}

function ReservedCard({ locale, gift }: { locale: Locale; gift: GiftRedemption }) {
  const t = giftStrings(locale);
  const { left, percent } = giftProgress(gift);
  return (
    <section aria-labelledby="pro-gift-title" className="mb-6 border border-border bg-card p-5 sm:p-6">
      <h2 id="pro-gift-title" className="text-item text-foreground">
        {t.reservedTitle(left, gift.days)}
      </h2>
      <p className="mt-1 text-ui text-muted-foreground">{t.reservedBody(gift.code, formatProLastDay(locale, gift.holdUntil))}</p>
      <div className="mt-4 flex items-center gap-3">
        <Progress value={percent} aria-label={t.counted(gift.learned, gift.needed)} className="h-2 rounded-none" />
        <span className="shrink-0 text-meta font-medium text-foreground tabular-nums">{t.counted(gift.learned, gift.needed)}</span>
      </div>
      <p className="mt-2 text-meta text-muted-foreground">{t.countedNote}</p>
      <Button asChild className="mt-4 h-11 md:h-10">
        <Link href={localePath(locale, "/interview/")}>{t.start}</Link>
      </Button>
    </section>
  );
}
