import { ArrowRight, CalendarCheck, Code2, Puzzle } from "lucide-react";
import Link from "next/link";
import { challengePath } from "@/features/challenge/challenge";
import { JD_PATH } from "@/features/jd/pitch";
import { NotebookCover, type CoverId } from "@/features/notebook/notebook-cover";
import { localePath, type Locale } from "@/lib/i18n";
import { todayCardStrings } from "../today-strings";

const COVERS: CoverId[] = ["java-core", "java-concurrency", "database", "spring", "system-design", "docker-devops", "automation-testing"];

// Hàng cuối: kệ bảy cuốn sổ tay (mỗi cuốn một link) và ba lối đi khác.
export function MemberShelf({ locale, from, hasPlan }: { locale: Locale; from: string | null; hasPlan: boolean }) {
  const text = todayCardStrings(locale);
  const links = [
    hasPlan ? { href: localePath(locale, "/me/plan/"), icon: CalendarCheck, label: text.planOpen } : { href: localePath(locale, JD_PATH), icon: CalendarCheck, label: text.planNew },
    { href: challengePath(locale), icon: Puzzle, label: text.challenge },
    { href: localePath(locale, "/practice/"), icon: Code2, label: text.practice },
  ];
  return (
    <div className="mh-foot">
      <section className="mh-shelf" aria-labelledby="member-notebooks">
        <div className="mh-shelf-text">
          <h2 id="member-notebooks" className="text-heading text-foreground">
            {text.notebook.title}
          </h2>
          <p className="mt-2 text-lead text-pretty text-foreground">{text.notebook.line}</p>
          {from && <p className="text-lead text-foreground tabular-nums">{text.notebook.from(from)}</p>}
          <Link href={localePath(locale, "/notebooks/")} prefetch={false} className="group mt-3 inline-flex min-h-11 items-center gap-1.5 text-ui font-semibold text-primary">
            {text.notebook.open}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mh-books" aria-hidden="true">
          {COVERS.map((id) => (
            <Link key={id} href={localePath(locale, `/notebooks/${id}/`)} prefetch={false} tabIndex={-1} className="mh-book">
              <NotebookCover id={id} className="h-auto w-full" />
            </Link>
          ))}
        </div>
      </section>
      <nav aria-label={text.also} className="mh-also">
        {links.map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href} prefetch={false} className="group">
            <Icon className="size-6 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{label}</span>
            <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
