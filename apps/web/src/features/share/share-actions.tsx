"use client";

import { Check, Download, Link2 } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";

const strings = {
  vi: { copy: "Sao chép link", copied: "Đã chép", copyFailed: "Trình duyệt chặn chép. Hãy chép từ thanh địa chỉ.", download: "Tải ảnh" },
  en: { copy: "Copy link", copied: "Copied", copyFailed: "Your browser blocked copying. Copy it from the address bar.", download: "Download image" },
};

// Hai nút của thẻ kết quả: chép link (kèm ?ref=share) và tải ảnh 1200×630 (Threads cần ảnh để đăng). `url` tuyệt đối,
// `image` cùng origin nên thuộc tính download tải thẳng về máy.
export function ShareActions({ locale, url, image, fileName, className, children }: { locale: Locale; url: string; image: string; fileName: string; className?: string; children?: ReactNode }) {
  const t = strings[locale];
  const { isCopied, copy } = useCopy();
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Button type="button" size="sm" onClick={() => void copy(url).then((isOk) => !isOk && toast.error(t.copyFailed))}>
        {isCopied ? <Check /> : <Link2 />}
        <span role="status">{isCopied ? t.copied : t.copy}</span>
      </Button>
      <Button asChild size="sm" variant="outline">
        <a href={image} download={fileName}>
          <Download />
          {t.download}
        </a>
      </Button>
      {children}
    </div>
  );
}
