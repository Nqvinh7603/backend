"use client";

import { CalendarClock, Network, SquareStack } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { todayStrings } from "./strings";

const ICONS = [SquareStack, CalendarClock, Network];

// Phần dưới tiêu đề Hôm nay. Thành viên: bảng ba việc (children). Khách: nút "Tạo tài khoản miễn phí" + "Đọc thử"
// rồi ba điểm giá trị, thay cho bảng số liệu chỉ có nghĩa khi đã đăng nhập.
// Lúc chưa biết là ai (server, đang hỏi /api/me) vẽ bản khách: đa số người mở trang chủ là khách và máy tìm kiếm cũng thấy bản này.
export function HomeStart({ locale, questionTotal, children }: { locale: Locale; questionTotal: number; children: ReactNode }) {
  const { user } = useCurrentUser();
  if (user) return children;
  const text = todayStrings(locale).guest;
  return (
    <>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild size="lg" className="h-12 px-6 text-lead font-semibold">
          <Link href={localePath(locale, "/signup/")}>{text.signUp}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 px-6 text-lead font-semibold">
          <Link href={localePath(locale, "/interview/")}>{text.tryIt}</Link>
        </Button>
      </div>
      <ul aria-label={text.label} className="mt-10 grid gap-6 border-t border-border pt-8 sm:grid-cols-3">
        {text.points(questionTotal).map((point, index) => {
          const Icon = ICONS[index];
          return (
            <li key={point.title} className="min-w-0">
              <span className="flex size-10 items-center justify-center bg-primary-light text-primary" aria-hidden="true">
                <Icon className="size-5" />
              </span>
              <p className="mt-3 text-item text-foreground">{point.title}</p>
              <p className="mt-1 text-desc text-muted-foreground">{point.body}</p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
