import Link from "next/link";
import type { ReactNode } from "react";
import type { GroupHook } from "./group-hooks";
import { QuizText } from "./quiz-text";
import "./group-entry.css";

// Một mục trong mục lục Phỏng vấn (trang chủ và /interview/): tên nhóm, số câu, hai câu hỏi thật, rồi các chủ đề bên trong.
export function GroupEntry({ href, title, count, unit, note, hooks, children }: { href: string; title: string; count: number; unit: string; note?: string; hooks: readonly GroupHook[]; children?: ReactNode }) {
  return (
    <div className="ge">
      <h3 className="ge-head">
        <Link href={href} prefetch={false}>
          {title}
        </Link>
        <span className="ge-count">
          {count} {unit}
        </span>
      </h3>
      <ul className="ge-hooks">
        {hooks.map((hook) => (
          <li key={hook.href}>
            <Link href={hook.href} prefetch={false}>
              <QuizText text={hook.title} />
            </Link>
          </li>
        ))}
      </ul>
      {note && <p className="ge-note">{note}</p>}
      {children}
    </div>
  );
}
