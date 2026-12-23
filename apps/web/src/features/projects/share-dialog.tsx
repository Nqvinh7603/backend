"use client";

import { Check, Download, Link2, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { localePath, type Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { cardPath, cardText, CARD_VARIANTS, type CardVariant } from "./share-card";
import { shareStrings, TRY_PATH } from "./try-strings";

// Nguồn ghi cho người bấm link chia sẻ (features/acquisition): /admin/sources đếm được lượt đăng ký từ ảnh stack.
export const SHARE_REF = "stack-card";

// Nút "Chia sẻ" ảnh stack (tab "Câu sẽ bị hỏi" và bản thử của khách): chọn khổ ngang / dọc, xem trước, tải PNG, chia sẻ
// ảnh bằng bảng chia sẻ của máy (Web Share có file, chủ yếu điện thoại), chép link bản thử. Ảnh chỉ có mã công nghệ + số
// câu (share-card.ts), máy chủ vẽ và cache theo URL.
export function ShareStackButton({ locale, stack, count, className }: { locale: Locale; stack: string[]; count: number; className?: string }) {
  const t = shareStrings(locale);
  const [variant, setVariant] = useState<CardVariant>("wide");
  const [isBusy, setBusy] = useState(false);
  const { isCopied, copy } = useCopy();
  const src = cardPath(locale, variant, stack);
  const fileName = `steelreed-stack-${variant}.png`;
  const shareUrl = () => `${window.location.origin}${localePath(locale, TRY_PATH)}?ref=${SHARE_REF}`;
  const canShareFiles = () => typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], fileName, { type: "image/png" })] });

  const image = async () => {
    const response = await fetch(src);
    if (!response.ok) throw new Error(String(response.status));
    return response.blob();
  };

  const download = async () => {
    setBusy(true);
    try {
      const url = URL.createObjectURL(await image());
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error(t.failed);
    } finally {
      setBusy(false);
    }
  };

  const shareNative = async () => {
    setBusy(true);
    try {
      const file = new File([await image()], fileName, { type: "image/png" });
      await navigator.share({ files: [file], text: cardText(locale, stack, count, window.location.host).shareText, url: shareUrl() });
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") toast.error(t.failed);
    } finally {
      setBusy(false);
    }
  };

  const { width, height } = CARD_VARIANTS[variant];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className={className}>
          <Share2 />
          {t.share}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.lead}</DialogDescription>
        </DialogHeader>
        <div className="inline-flex w-full" role="radiogroup" aria-label={t.preview}>
          {(["wide", "tall"] as const).map((option, index) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={variant === option}
              onClick={() => setVariant(option)}
              className={cn("h-9 flex-1 rounded-none border px-3 text-tag first:rounded-l-lg last:rounded-r-lg", index > 0 && "-ml-px", variant === option ? "relative z-10 border-primary bg-primary-light text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground")}
            >
              {option === "wide" ? t.wide : t.tall}
            </button>
          ))}
        </div>
        <div className="grid place-items-center border border-border bg-muted p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh PNG do /card/stack vẽ, không qua bộ tối ưu ảnh */}
          <img key={src} src={src} alt={t.preview} width={width} height={height} className={cn("h-auto w-full", variant === "tall" && "max-h-[50vh] w-auto")} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={download} disabled={isBusy}>
            <Download />
            {t.download}
          </Button>
          {canShareFiles() && (
            <Button variant="outline" onClick={shareNative} disabled={isBusy}>
              <Share2 />
              {t.shareNative}
            </Button>
          )}
          <Button variant="outline" onClick={() => void copy(shareUrl())}>
            {isCopied ? <Check /> : <Link2 />}
            {isCopied ? t.copied : t.copyLink}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
