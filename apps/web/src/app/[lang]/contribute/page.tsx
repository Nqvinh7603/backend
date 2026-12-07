import { ArrowRight, Check, ListChecks, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { contributeStrings, CONTRIBUTE_PATH, MY_CONTRIBUTIONS_PATH, NEW_CONTRIBUTION_PATH, TERMS_ANCHOR } from "@/features/contribute/strings";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/contribute">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = contributeStrings(lang);
  return pageMetadata({ locale: lang, path: CONTRIBUTE_PATH, title: text.title, description: text.metaDescription, siteName: getStrings(lang).siteTitle });
}

// Chương trình đóng góp, giai đoạn 1 (07/12/2026): trang công khai giải thích nhận gì, checklist chất lượng (rút từ
// docs/content-style.md), không nhận gì, phần thưởng (1 tháng Pro + ghi công) và quyền tác giả. Nút gửi dẫn tới form
// /me/contributions/new/ (proxy bắt đăng nhập).
export default async function ContributePage({ params }: PageProps<"/[lang]/contribute">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = contributeStrings(lang);

  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={text.title} lead={text.lead}>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild className="h-11">
            <Link href={localePath(lang, NEW_CONTRIBUTION_PATH)}>
              {text.cta}
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11">
            <Link href={localePath(lang, MY_CONTRIBUTIONS_PATH)}>{text.mine}</Link>
          </Button>
        </div>
      </PageHeader>

      <section className="mt-12" aria-labelledby="contribute-reward">
        <h2 id="contribute-reward" className="text-heading text-foreground">
          {text.rewardTitle}
        </h2>
        <dl className="mt-4 grid border-y border-border sm:grid-cols-2">
          {text.reward.map((item) => (
            <div key={item.title} className="border-b border-border py-5 last:border-b-0 sm:border-b-0 sm:border-l sm:px-5 sm:first:border-l-0 sm:first:pl-0">
              <dt className="text-item text-primary">{item.title}</dt>
              <dd className="mt-1 text-desc text-muted-foreground">{item.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12" aria-labelledby="contribute-accept">
        <h2 id="contribute-accept" className="text-heading text-foreground">
          {text.acceptTitle}
        </h2>
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {text.accept.map((item) => (
            <li key={item.title} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-3 py-4">
              <Check className="mt-1 size-4 text-success" aria-hidden="true" />
              <div>
                <p className="text-item text-foreground">{item.title}</p>
                <p className="mt-1 text-desc text-muted-foreground">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-12 grid gap-10 sm:grid-cols-2">
        <section aria-labelledby="contribute-checklist">
          <h2 id="contribute-checklist" className="flex items-center gap-2 text-heading text-foreground">
            <ListChecks className="size-5 text-muted-foreground" aria-hidden="true" />
            {text.checklistTitle}
          </h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-desc text-foreground marker:text-muted-foreground">
            {text.checklist.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="contribute-reject">
          <h2 id="contribute-reject" className="text-heading text-foreground">
            {text.rejectTitle}
          </h2>
          <ul className="mt-4 space-y-2">
            {text.reject.map((line) => (
              <li key={line} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2 text-desc text-foreground">
                <X className="mt-1 size-4 text-destructive" aria-hidden="true" />
                {line}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-12" aria-labelledby="contribute-steps">
        <h2 id="contribute-steps" className="text-heading text-foreground">
          {text.stepsTitle}
        </h2>
        <ol className="mt-4 divide-y divide-border border-y border-border">
          {text.steps.map((step, index) => (
            <li key={step} className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-3 py-4">
              <span className="flex size-7 items-center justify-center bg-primary text-ui font-semibold text-primary-foreground tabular-nums" aria-hidden="true">
                {index + 1}
              </span>
              <span className="text-desc text-foreground">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12 border-t border-border pt-8" aria-labelledby="contribute-licence">
        <h2 id="contribute-licence" className="text-heading text-foreground">
          {text.licenceTitle}
        </h2>
        <p className="mt-2 max-w-[70ch] text-desc text-muted-foreground">
          {text.licence}{" "}
          <Link href={localePath(lang, TERMS_ANCHOR[lang])} className="font-medium text-primary underline-offset-4 hover:underline">
            {text.licenceLink}
          </Link>
          .
        </p>
        <Button asChild className="mt-6 h-11">
          <Link href={localePath(lang, NEW_CONTRIBUTION_PATH)}>
            {text.cta}
            <ArrowRight />
          </Link>
        </Button>
      </section>
    </PageBody>
  );
}
