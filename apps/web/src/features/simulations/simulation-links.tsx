import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { flowsForPosts } from "./layout";
import { simulationStrings } from "./strings";

// Link sang mô phỏng (/architecture/<id>/) cho bài viết hoặc câu hỏi có bài liên quan tới một luồng: xem mô hình chạy
// từng bước dễ hình dung hơn đọc chữ (chủ dự án 04/12/2026, nhất là Kafka, RabbitMQ).
export function SimulationLinks({ locale, posts, className }: { locale: Locale; posts: string[]; className?: string }) {
  const flows = flowsForPosts(posts);
  if (flows.length === 0) return null;
  const text = simulationStrings(locale);
  return (
    <ul className={cn("divide-y divide-border overflow-clip rounded-2xl border border-border bg-card", className)}>
      {flows.map((flow) => (
        <li key={flow.id}>
          <Link href={localePath(locale, `/architecture/${flow.id}/`)} className="group block px-4 py-3 transition-colors hover:bg-item-hover">
            <span className="block text-desc font-medium text-foreground wrap-anywhere group-hover:text-primary">{flow.title[locale]}</span>
            <span className="block text-meta text-muted-foreground">{text.watch}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
