"use client";

import { BriefcaseBusiness, Check, Link2, Mail, Share2 } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { siFacebook, siX } from "simple-icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { shareTargets, type ShareTarget } from "./share-links";

const strings = {
  vi: { share: "Chia sẻ", copy: "Sao chép liên kết", copied: "Đã chép", copyFailed: "Trình duyệt chặn chép. Hãy chép từ thanh địa chỉ.", email: "Email" },
  en: { share: "Share", copy: "Copy link", copied: "Copied", copyFailed: "Your browser blocked copying. Copy it from the address bar.", email: "Email" },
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
// `variant`, `size`: mặc định là nút chữ xám nhỏ ở hàng meta; nơi chia sẻ là việc chính (kết quả trò chơi) thì đặt nút đặc, lớn.
// `compact`: màn hẹp chỉ hiện icon (nhãn vẫn đọc được bằng trình đọc màn hình), để hàng meta không rớt dòng.
export function ShareButton({ locale, url, title, description, compact, variant = "ghost", size = "sm", className }: { locale: Locale; url: string; title: string; description?: string; compact?: boolean; variant?: ComponentProps<typeof Button>["variant"]; size?: ComponentProps<typeof Button>["size"]; className?: string }) {
  const text = strings[locale];
  const [isOpen, setOpen] = useState(false);
  const { isCopied, copy } = useCopy();

  function onOpenChange(next: boolean) {
    const canShareNatively = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;
    if (next && canShareNatively) {
      navigator.share({ title, text: description, url }).catch(() => setOpen(true));
      return;
    }
    setOpen(next);
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button variant={variant} size={size} className={cn(variant === "ghost" && "h-9 gap-1.5 px-2.5 text-ui font-semibold text-muted-foreground hover:text-foreground", className)}>
          <Share2 className="size-4" />
          <span className={cn(compact && "max-sm:sr-only")}>{text.share}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void copy(url).then((isOk) => !isOk && toast.error(text.copyFailed));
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
