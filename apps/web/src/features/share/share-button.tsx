"use client";

import { BriefcaseBusiness, Check, Link2, Mail, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { siFacebook, siX } from "simple-icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { shareTargets, type ShareTarget } from "./share-links";

const strings = {
  vi: { share: "Chia sẻ", copy: "Sao chép liên kết", copied: "Đã chép", email: "Email" },
  en: { share: "Share", copy: "Copy link", copied: "Copied", email: "Email" },
};

function BrandIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-current">
      <path d={path} />
    </svg>
  );
}

const icons: Record<ShareTarget["key"], React.ReactNode> = {
  facebook: <BrandIcon path={siFacebook.path} />,
  linkedin: <BriefcaseBusiness />,
  x: <BrandIcon path={siX.path} />,
  email: <Mail />,
};

const labels: Record<ShareTarget["key"], string> = { facebook: "Facebook", linkedin: "LinkedIn", x: "X", email: "Email" };

// Nút "Chia sẻ": điện thoại (màn chạm, có navigator.share) mở bảng chia sẻ của máy; còn lại mở menu nhỏ
// gồm Sao chép liên kết và bốn link chia sẻ. `url` là địa chỉ tuyệt đối (canonical) của trang.
// `compact`: màn hẹp chỉ hiện icon (nhãn vẫn đọc được bằng trình đọc màn hình), để hàng meta không rớt dòng.
export function ShareButton({ locale, url, title, description, compact, className }: { locale: Locale; url: string; title: string; description?: string; compact?: boolean; className?: string }) {
  const text = strings[locale];
  const [isOpen, setOpen] = useState(false);
  const [isCopied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function onOpenChange(next: boolean) {
    const canShareNatively = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;
    if (next && canShareNatively) {
      navigator.share({ title, text: description, url }).catch(() => setOpen(true));
      return;
    }
    setOpen(next);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Không có quyền clipboard (http, trình duyệt cũ): chép qua ô nhập tạm.
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.append(field);
      field.select();
      const isCopied = document.execCommand("copy");
      field.remove();
      if (!isCopied) return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className={cn("h-9 gap-1.5 px-2.5 text-[14px] font-medium text-muted-foreground hover:text-foreground", className)}>
          <Share2 className="size-4" />
          <span className={cn(compact && "max-sm:sr-only")}>{text.share}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void copy();
          }}
        >
          {isCopied ? <Check className="text-success" /> : <Link2 />}
          <span role="status">{isCopied ? text.copied : text.copy}</span>
        </DropdownMenuItem>
        {shareTargets(url, title, description).map((target) => (
          <DropdownMenuItem key={target.key} asChild>
            <a href={target.href} target={target.key === "email" ? undefined : "_blank"} rel="noopener noreferrer">
              {icons[target.key]}
              {target.key === "email" ? text.email : labels[target.key]}
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
