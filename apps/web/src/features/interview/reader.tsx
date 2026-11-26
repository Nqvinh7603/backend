import type { ReactNode } from "react";
import { localePath, type Locale } from "@/lib/i18n";
import { QuestionList, type ListItem } from "./question-list";

// Khung trình đọc câu hỏi của một chủ đề: cột trái 300px dính (danh sách câu), cột phải nội dung (đọc ~70 ký tự một dòng).
// Là công cụ hai cột nên neo sát lề trái vùng nội dung (không căn giữa): màn rộng / sidebar thu gọn không còn khoảng trống thừa bên trái.
// Màn hẹp: cột trái thành một dòng "← chủ đề | Danh sách câu" trên đầu câu hỏi, danh sách mở trong sheet trái.
export function ReaderLayout({ locale, topic, items, current, children }: { locale: Locale; topic: { id: string; title: string }; items: ListItem[]; current?: string; children: ReactNode }) {
  return (
    <div className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="grid max-w-[1180px] gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12">
        <QuestionList locale={locale} items={items} current={current} topic={{ title: topic.title, href: localePath(locale, `/interview/${topic.id}/`) }} />
        <div className="min-w-0 max-w-[44rem]">{children}</div>
      </div>
    </div>
  );
}
