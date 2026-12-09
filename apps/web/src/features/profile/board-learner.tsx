import { UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { localePath, type Locale } from "@/lib/i18n";
import { boardName, type BoardPerson } from "./board";
import { profileStrings } from "./strings";

// Ô "Người học" của bảng xếp hạng (bảng học tập và bảng Thử thách): ảnh và tên như header; chỉ hồ sơ công khai có link /u/<tên>.
// Tên rỗng thì "Học viên #<bí danh>" với biểu tượng trung tính. `isMe` thêm nhãn "Bạn".
export function BoardLearner({ locale, person, isMe, detail }: { locale: Locale; person: BoardPerson; isMe?: boolean; detail?: ReactNode }) {
  const text = profileStrings(locale).board;
  const name = boardName(person, text.alias);
  const sub = detail ?? (person.username ? `@${person.username}` : null);
  const body = (
    <>
      <Avatar className="size-8 shrink-0">
        {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" referrerPolicy="no-referrer" />}
        {person.name || person.username ? (
          <MemberFallback id={person.username ?? person.name} name={person.name || person.username} className="text-meta" />
        ) : (
          <AvatarFallback>
            <UserRound className="size-4 text-muted-foreground" aria-hidden />
          </AvatarFallback>
        )}
      </Avatar>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-2">
          <span className={`truncate text-ui font-semibold text-foreground ${person.username ? "group-hover:text-primary" : person.name ? "" : "tabular-nums"}`} title={name}>
            {name}
          </span>
          {isMe && <span className="shrink-0 border border-primary px-1.5 text-meta font-semibold text-primary">{text.you}</span>}
        </span>
        {sub && <span className="block truncate text-meta text-muted-foreground tabular-nums">{sub}</span>}
      </span>
    </>
  );
  if (!person.username) return <span className="flex min-w-0 items-center gap-3">{body}</span>;
  return (
    <a href={localePath(locale, `/u/${person.username}/`)} className="group flex min-w-0 items-center gap-3">
      {body}
    </a>
  );
}
