import { ArrowRight, CalendarCheck, Cloud, CodeXml, Database, GitPullRequest, Network, Siren, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import type { HubCounts, HubRow, HubRowKey } from "./practice-hub-model";
import { practiceHubStrings } from "./practice-hub-strings";

const LOOK: Record<HubRowKey, { icon: LucideIcon; color: string }> = {
  simulations: { icon: Network, color: "var(--kind-code)" },
  sql: { icon: Database, color: "var(--kind-code)" },
  java: { icon: CodeXml, color: "var(--kind-code)" },
  aws: { icon: Cloud, color: "var(--kind-aws)" },
  review: { icon: GitPullRequest, color: "var(--kind-review)" },
  miniwallet: { icon: Wallet, color: "var(--kind-project)" },
  incident: { icon: Siren, color: "var(--kind-incident)" },
};

// Luyện tập (/practice/, 22/12/2026): một trang gom bảy loại bài, xếp dễ → khó, mỗi loại một dòng nói làm gì, mất bao lâu và
// phần nào miễn phí. Khách thấy nút mở bài mẫu, thành viên thấy nút mở danh sách: cả hai có sẵn trong HTML tĩnh và được chọn
// trước khi vẽ (globals.css .hide-for-guests / .hide-for-members), nên trang không nhảy sau /api/me.
export function PracticeHub({ locale, rows, counts, challengeHref }: { locale: Locale; rows: HubRow[]; counts: HubCounts; challengeHref: string }) {
  const text = practiceHubStrings(locale);
  return (
    <>
      <PageHeader title={text.title} lead={text.lead} />
      <ol className="mt-8 border-t border-border">
        {rows.map((row, index) => {
          const { icon: Icon, color } = LOOK[row.key];
          const copy = text.rows[row.key];
          return (
            <li key={row.key} style={{ "--kind": color } as CSSProperties} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 gap-y-4 border-b border-border py-6 lg:grid-cols-[2.5rem_minmax(0,1fr)_13rem] lg:gap-x-6">
              <span className="grid size-10 place-items-center border border-border bg-card text-(--kind)" aria-hidden="true">
                <Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-item text-foreground">
                  <span className="font-normal text-muted-foreground tabular-nums">{index + 1}.</span> {copy.title}
                </h2>
                <p className="mt-1 max-w-prose text-desc text-pretty text-foreground">{copy.what}</p>
                <p className="mt-2 text-desc text-muted-foreground">
                  {copy.time} · {copy.free(counts[row.key])}
                </p>
              </div>
              <div className="col-start-2 flex flex-col items-start gap-1 lg:col-start-3 lg:items-stretch">
                {/* Khách: bài mẫu. Loại bài khách xem được cả danh sách thì có thêm link chữ tới danh sách. */}
                <Button asChild variant="outline" className="hide-for-members lg:w-full">
                  <Link href={localePath(locale, row.samplePath)}>{text.sample}</Link>
                </Button>
                <Button asChild variant="outline" className="hide-for-guests lg:w-full">
                  <Link href={localePath(locale, row.listPath)} prefetch={false}>
                    {text.open}
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
                {row.isListOpen && (
                  <Link href={localePath(locale, row.listPath)} className="hide-for-members inline-flex min-h-8 items-center self-start text-ui font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline lg:self-center">
                    {text.all(counts[row.key].total)}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-6 flex items-start gap-2.5 text-desc text-muted-foreground">
        <CalendarCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          {text.challenge}{" "}
          <Link href={challengeHref} className="font-semibold text-primary underline-offset-4 hover:underline">
            {text.challengeLink}
          </Link>
        </span>
      </p>
    </>
  );
}
