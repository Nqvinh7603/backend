import { ArrowRight, CalendarCheck, Cloud, CodeXml, Database, GitPullRequest, Network, Siren, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { HubList } from "./hub-list";
import { HubSpecimen, type SpecimenData } from "./hub-specimens";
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

// Luyện tập (/practice/, 22/12/2026): bảy loại bài xếp dễ → khó. Chọn một loại thì thấy ngay một mẩu thật của nó và đúng một nút
// chính. Khách thấy nút mở bài mẫu, thành viên thấy nút mở danh sách: cả hai có sẵn trong HTML tĩnh và được chọn trước khi vẽ
// (globals.css .hide-for-guests / .guest-only), nên trang không nhảy sau /api/me.
export function PracticeHub({ locale, rows, counts, specimens, challengeHref }: { locale: Locale; rows: HubRow[]; counts: HubCounts; specimens: SpecimenData; challengeHref: string }) {
  const text = practiceHubStrings(locale);
  const items = rows.map((row, index) => {
    const { icon: Icon, color } = LOOK[row.key];
    const copy = text.rows[row.key];
    return {
      key: row.key,
      row: (
        <>
          <Icon className="size-5 shrink-0 text-(--kind)" style={{ "--kind": color } as CSSProperties} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-ui font-semibold text-foreground">
              <span className="font-normal text-muted-foreground tabular-nums">{index + 1}.</span> {copy.title}
            </span>
            <span className="block text-meta text-muted-foreground">{copy.time}</span>
          </span>
          <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{text.count(counts[row.key].total)}</span>
        </>
      ),
      panel: (
        <div className="grid gap-5">
          <div>
            <h2 className="text-subhead text-foreground">{copy.title}</h2>
            <p className="mt-1.5 max-w-prose text-lead text-pretty text-foreground">{copy.what}</p>
            <p className="mt-1.5 text-desc text-muted-foreground tabular-nums">{copy.free(counts[row.key])}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {/* Khách: bài mẫu. Loại bài khách xem được cả danh sách thì có thêm link chữ tới danh sách. */}
            <Button asChild size="lg" className="guest-only">
              <Link href={localePath(locale, row.samplePath)} prefetch={false}>
                {text.sample}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" className="hide-for-guests">
              <Link href={localePath(locale, row.listPath)} prefetch={false}>
                {text.open}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
            {row.isListOpen && (
              <Link href={localePath(locale, row.listPath)} prefetch={false} className="guest-only inline-flex min-h-11 items-center text-ui font-semibold text-foreground underline-offset-4 hover:underline">
                {text.all(counts[row.key].total)}
              </Link>
            )}
          </div>
          <HubSpecimen kind={row.key} locale={locale} data={specimens} />
        </div>
      ),
    };
  });
  return (
    <>
      <PageHeader title={text.title} lead={text.lead} />
      <HubList items={items} />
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
