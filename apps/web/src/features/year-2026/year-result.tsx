"use client";

import { Download, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { SHARE_REF } from "@/features/share/result-card";
import { ShareButton } from "@/features/share/share-button";
import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { yearStrings } from "./strings";
import { formatYear, titleOf, yearImagePath, yearResultPath } from "./year";
import { YearSheet } from "./year-sheet";

// data-focus-reader: ẩn thanh tab đáy của app ở điện thoại, không thì nó che nút Tải ảnh trên máy thấp.
export function YearResult({ locale, mask, onRestart }: { locale: Locale; mask: number; onRestart: () => void }) {
  const t = yearStrings(locale);
  const topRef = useRef<HTMLElement>(null);
  const image = yearImagePath(locale, "post", mask);
  const fileName = `steelreed-2026-${formatYear(mask)}.png`;

  useEffect(() => {
    topRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <div data-focus-reader="" className="mx-auto max-w-[32rem]">
      <section ref={topRef} tabIndex={-1} aria-label={t.logLabel} className="slide-up outline-none">
        <YearSheet locale={locale} mask={mask} />
      </section>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <ShareButton locale={locale} url={absoluteUrl(`${yearResultPath(locale, mask)}?ref=${SHARE_REF}`)} title={t.shareText(t.titles[titleOf(mask)].name)} variant="default" size="lg" className="max-sm:w-full" />
        <Button asChild variant="outline" size="lg" className="max-sm:flex-1">
          <a href={image} download={fileName} onClick={(event) => shareFile(event, image, fileName)}>
            <Download />
            {t.image}
          </a>
        </Button>
        <Button type="button" variant="ghost" size="lg" className="text-muted-foreground max-sm:flex-1" onClick={onRestart}>
          <RotateCcw />
          {t.again}
        </Button>
      </div>
      <p className="mt-6 text-ui text-pretty">
        <Link href={localePath(locale, "/jd/")} className="font-semibold text-primary hover:underline">
          {t.jd}
        </Link>
      </p>
    </div>
  );
}

// Điện thoại: đưa thẳng file ảnh vào bảng chia sẻ của máy (lưu vào Ảnh, đăng Threads); `download` trên iOS chỉ lưu vào Tệp. Máy tính, hoặc
// trình duyệt không chia sẻ được file, thì tải về như link thường.
function shareFile(event: MouseEvent<HTMLAnchorElement>, image: string, fileName: string) {
  const probe = new File([], fileName, { type: "image/png" });
  if (!matchMedia("(pointer: coarse)").matches || typeof navigator.canShare !== "function" || !navigator.canShare({ files: [probe] })) return;
  event.preventDefault();
  void fetch(image)
    .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(`image ${response.status}`))))
    .then((blob) => navigator.share({ files: [new File([blob], fileName, { type: "image/png" })] }))
    .catch((cause: unknown) => {
      // Tự đóng bảng chia sẻ thì thôi; lỗi khác thì mở ảnh để giữ tay lưu.
      if (!(cause instanceof DOMException && cause.name === "AbortError")) window.location.assign(image);
    });
}
