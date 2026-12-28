import { formatVnd } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LINES, TEXT } from "./diff-lines";
import { courseStrings } from "./strings";
import { ledgerSum, OPENING, walletReducer } from "./wallet-demo";

// Hình của một khoá ở trang danh sách: đúng thứ người học làm ra. Ví: sổ cái sau hai lần chuyển. Git: đoạn diff của chương 3.
export function CourseSpecimen({ locale, slug, className }: { locale: Locale; slug: string; className?: string }) {
  return <figure className={cn("m-0 min-w-0 overflow-hidden rounded-2xl border border-border bg-card", className)}>{slug === "git" ? <DiffSpecimen locale={locale} /> : <LedgerSpecimen locale={locale} />}</figure>;
}

function LedgerSpecimen({ locale }: { locale: Locale }) {
  const t = courseStrings(locale).demo;
  const wallet = walletReducer(walletReducer(OPENING, { type: "transfer" }), { type: "transfer" });
  return (
    <>
      <figcaption className="border-b border-border px-4 py-2.5 text-desc text-muted-foreground">{t.ledger}</figcaption>
      <table className="w-full text-ui tabular-nums">
        <tbody>
          {wallet.entries.map((entry) => (
            <tr key={entry.id} className="border-b border-border">
              <td className="py-2.5 pl-4 text-muted-foreground">{t.transfer(entry.transfer)}</td>
              <td className="px-3 py-2.5 text-foreground">{t.names[entry.account]}</td>
              <td className="py-2.5 pr-4 text-right text-foreground">{`${entry.amount > 0 ? "+" : "−"}${formatVnd(Math.abs(entry.amount))}`}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={2} className="py-2.5 pl-4 font-semibold text-foreground">
              {t.sum}
            </td>
            <td className="py-2.5 pr-4 text-right font-semibold text-foreground">{formatVnd(ledgerSum(wallet))}</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

function DiffSpecimen({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  return (
    <>
      <figcaption className="border-b border-border px-4 py-2.5 text-desc text-muted-foreground">{t.tab}</figcaption>
      <pre className="scrollbar-clean overflow-x-auto py-3 font-mono text-desc leading-7" tabIndex={0}>
        {LINES.map((line) => (
          <span key={line.code} className={cn("block w-max min-w-full px-4 whitespace-pre text-foreground", line.sign === "+" && "bg-diff-add", line.sign === "-" && "bg-diff-del")}>
            <span className="mr-2 text-muted-foreground">{line.sign}</span>
            {line.code}
          </span>
        ))}
      </pre>
      <p className="border-t border-border px-4 py-2.5 text-desc text-pretty text-foreground">{t.tests}</p>
    </>
  );
}
