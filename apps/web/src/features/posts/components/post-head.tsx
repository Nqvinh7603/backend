import { isTechArt, TechMark, techStyle } from "@/features/interview/tech-logo";
import { cn } from "@/lib/utils";
import type { PostLook } from "../post-look";
import { PostArt } from "./post-art";
import "@/features/notebook/notebook.css";
import "./post-head.css";

// Đầu bài (23/12/2026, chủ dự án: "ở ngoài nền như vậy, bấm vào thì nó như này, có kì không"): đúng tấm thẻ người đọc vừa bấm ở
// Thư viện, mở lớn ra. Cùng logo, cùng màu, tên bài chỉ hiện một lần. Bìa vẽ sẵn (cover-src.ts) chỉ còn là ảnh khi chia sẻ link.
// Không có nhãn chặng phía trên tên bài (24/12/2026): link về chặng nằm ở dòng ngày, số phút bên dưới (post-view.tsx).
export function PostHead({ look, title, description }: { look: PostLook; title: string; description: string }) {
  return (
    <div data-nb-book={look.cover} style={techStyle(look.art)} className="post-head">
      <h1 className="text-title-sm text-balance text-foreground sm:text-title">{title}</h1>
      <p className="text-lead text-muted-foreground">{description}</p>
      <PostArt art={look.art} className="post-head-art" />
    </div>
  );
}

export function PostThumb({ look, className }: { look: PostLook; className?: string }) {
  const { art } = look;
  return (
    <span data-nb-book={look.cover} data-logo={isTechArt(art) || undefined} style={techStyle(art)} className={cn("post-thumb size-14", className)} aria-hidden="true">
      {isTechArt(art) ? <TechMark art={art} className="size-8" /> : <PostArt art={art} className="w-12" />}
    </span>
  );
}
