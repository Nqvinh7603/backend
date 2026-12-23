import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/page-header";
import { CONTACT_EMAIL, LEGAL_PATHS } from "@/features/legal/content";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { POLICY_SLUGS, policyPath, policyStrings, priceRows, showAiInterview } from "./policy";
import { priceChange } from "./price-change";
import type { PolicyData } from "./server/policy-data";

export function policyMetadata(locale: Locale): Metadata {
  const t = policyStrings(locale);
  const base = pageMetadata({ locale, path: POLICY_SLUGS[locale], title: t.title, description: t.meta, siteName: getStrings(locale).siteTitle });
  const vi = absoluteUrl(policyPath("vi"));
  return { ...base, alternates: { canonical: absoluteUrl(policyPath(locale)), languages: { vi, en: absoluteUrl(policyPath("en")), "x-default": vi } } };
}

const H2 = "scroll-mt-20 text-subhead text-foreground";
const LIST = "mt-2 grid list-disc gap-1.5 pl-5 text-desc text-muted-foreground marker:text-border";

// Chính sách gói & nâng cấp: bảng giá (từ cấu hình), các mục ngắn dạng gạch đầu dòng, bảng ví dụ tính sẵn.
export function PolicyPage({ locale, data }: { locale: Locale; data: PolicyData }) {
  const t = policyStrings(locale);
  const rows = priceRows(locale, data.plans, data.combo, data.notebooks);
  const change = priceChange(data.plans, locale);
  const sections = t.sections(CONTACT_EMAIL);
  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={t.title} lead={t.lead}>
        <p className="mt-2 text-meta text-muted-foreground">{t.updated}</p>
      </PageHeader>

      <nav aria-label={t.title} className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-ui">
        {[{ id: "gia", title: t.pricesTitle }, ...(change ? [{ id: "gia-moi", title: t.changeTitle(change.day) }] : []), ...sections, { id: "vi-du", title: t.examplesTitle }].map((s) => (
          <a key={s.id} href={`#${s.id}`} className="text-primary underline-offset-4 hover:underline">
            {s.title}
          </a>
        ))}
      </nav>

      <section className="mt-8" aria-labelledby="gia">
        <h2 id="gia" className={H2}>{t.pricesTitle}</h2>
        {rows.length === 0 ? (
          <p className="mt-2 text-desc text-muted-foreground">
            {t.pricesEmpty}{" "}
            <Link href={localePath(locale, "/pro/")} className="font-semibold text-primary underline-offset-4 hover:underline">{t.plansLink}</Link>
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[32rem] text-left text-ui">
              <thead className="bg-muted/50 text-meta text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold sm:px-4">{t.colPlan}</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold sm:px-4">{t.colPrice}</th>
                  <th scope="col" className="px-3 py-2 font-semibold sm:px-4">{t.colNote}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.name} className="border-t border-border">
                    <th scope="row" className="px-3 py-2 font-medium text-foreground sm:px-4">{row.name}</th>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-foreground sm:px-4">{row.price}</td>
                    <td className="px-3 py-2 text-muted-foreground sm:px-4">{row.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Giá đã báo trước: có khi API gửi lịch đổi giá, tự mất khi giá mới có hiệu lực (bảng trên khi đó là giá mới). */}
      {change && (
        <section className="mt-8" aria-labelledby="gia-moi">
          <h2 id="gia-moi" className={H2}>{t.changeTitle(change.day)}</h2>
          <p className="mt-2 text-desc text-muted-foreground">{t.changeLead(change.day)}</p>
          <div className="mt-3 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-ui">
              <thead className="bg-muted/50 text-meta text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold sm:px-4">{t.colPlan}</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold sm:px-4">{t.changeNow}</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold sm:px-4">{t.changeNext(change.day)}</th>
                </tr>
              </thead>
              <tbody>
                {change.rows.map((row) => (
                  <tr key={row.code} className="border-t border-border">
                    <th scope="row" className="px-3 py-2 font-medium text-foreground sm:px-4">{row.name}</th>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground sm:px-4">{row.now}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-foreground sm:px-4">{row.next ?? t.changeEnds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={LIST}>
            {t.changeItems(change.day).map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      )}

      {sections.map((s) => (
        <section key={s.id} className="mt-8" aria-labelledby={s.id}>
          <h2 id={s.id} className={H2}>{s.title}</h2>
          <ul className={LIST}>
            {s.items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ))}

      {showAiInterview(data.launched) && (
        <section className="mt-8" aria-labelledby="ai">
          <h2 id="ai" className={H2}>{t.aiTitle}</h2>
          <ul className={LIST}>
            {t.aiItems.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      )}

      <section className="mt-8" aria-labelledby="vi-du">
        <h2 id="vi-du" className={H2}>{t.examplesTitle}</h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[32rem] text-left text-ui">
            <thead className="bg-muted/50 text-meta text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold sm:px-4">{t.exCase}</th>
                <th scope="col" className="px-3 py-2 font-semibold sm:px-4">{t.exResult}</th>
              </tr>
            </thead>
            <tbody>
              {t.examples.map(([situation, result]) => (
                <tr key={situation} className="border-t border-border align-top">
                  <td className="px-3 py-2 text-foreground sm:px-4">{situation}</td>
                  <td className="px-3 py-2 tabular-nums text-muted-foreground sm:px-4">{result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="mt-8 text-ui text-muted-foreground">
        {t.termsLine}{" "}
        <Link href={localePath(locale, LEGAL_PATHS.terms)} className="font-semibold text-primary underline-offset-4 hover:underline">{t.termsLink}</Link>.
      </p>
    </PageBody>
  );
}
