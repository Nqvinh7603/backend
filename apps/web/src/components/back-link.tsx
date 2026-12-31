import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Nút quay về dùng chung (31/12/2026): mọi trang con đặt đúng nút này ngay trên tên trang, chữ là tên trang cha.
export function BackLink({ href, label, scroll, className }: { href: string; label: string; scroll?: boolean; className?: string }) {
  return (
    <Button asChild variant="outline" size="sm" className={cn("mb-4 flex w-fit max-w-full pr-3.5 pl-2.5", className)}>
      <Link href={href} prefetch={false} scroll={scroll} data-back="">
        <ArrowLeft className="size-4 text-muted-foreground transition-transform duration-(--dur-fast) group-hover/button:-translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </Link>
    </Button>
  );
}
