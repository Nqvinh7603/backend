import { MessagesSquare } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { communityStrings } from "./community";
import { CommunityLink } from "./community-link";

// Thẻ cộng đồng ở Hôm nay: một khung kẻ tóc phẳng, ô biểu tượng navy, tên + một câu, một nút. Không gradient, không bóng.
// Vẽ trên server (trang cache cho khách); link đi qua /api/go/discord nên không cần phần client nào.
export function CommunityCard({ locale }: { locale: Locale }) {
  const text = communityStrings(locale);
  return (
    <section aria-labelledby="home-community" className="mt-10 flex flex-col gap-4 border border-border bg-card p-5 sm:flex-row sm:items-center sm:gap-5">
      <span className="flex size-10 shrink-0 items-center justify-center bg-primary text-primary-foreground" aria-hidden="true">
        <MessagesSquare className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="home-community" className="text-item text-balance text-foreground">
          {text.title}
        </h2>
        <p className="mt-1 text-desc text-pretty text-muted-foreground">{text.body}</p>
      </div>
      <CommunityLink surface="home" newTabLabel={text.newTab} className={cn(buttonVariants(), "self-start sm:self-center")}>
        {text.join}
      </CommunityLink>
    </section>
  );
}
