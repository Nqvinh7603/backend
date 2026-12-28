import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { GroupEntry } from "@/features/interview/group-entry";
import type { GroupHook } from "@/features/interview/group-hooks";
import { todayStrings } from "./strings";

// Các khối của trang chủ khách, dưới phần học từ số 0 và bản đồ hệ thống: tiêu đề mục, mục lục chủ đề.
// Vẽ trên server (trang được cache ở edge cho khách).

export function SectionHead({ id, title, link }: { id: string; title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 id={id} className="text-subhead text-balance text-foreground">
        {title}
      </h2>
      {link && (
        <Link href={link.href} className="inline-flex min-h-6 shrink-0 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
          {link.label}
        </Link>
      )}
    </div>
  );
}

export type HomeGroup = { id: string; title: string; questionCount: number; href: string; topics: readonly { id: string; title: string }[]; hooks: GroupHook[] };

// Mục lục chủ đề: cùng mục với trang Phỏng vấn (GroupEntry): tên, hai câu hỏi thật, các chủ đề bên trong, số câu.
export function TopicIndex({ locale, groups }: { locale: Locale; groups: HomeGroup[] }) {
  const text = todayStrings(locale);
  return (
    <section className="ps mt-16" aria-labelledby="home-topics">
      <SectionHead id="home-topics" title={text.topicsTitle} link={{ href: localePath(locale, "/interview/"), label: text.topicsAll(groups.length) }} />
      <ul className="ge-list mt-4">
        {groups.map((group) => (
          <li key={group.id}>
            <GroupEntry href={group.href} title={group.title} count={group.questionCount} unit={text.questionUnit} note={group.topics.length > 1 ? group.topics.map((topic) => topic.title).join(", ") : undefined} hooks={group.hooks} />
          </li>
        ))}
      </ul>
    </section>
  );
}
