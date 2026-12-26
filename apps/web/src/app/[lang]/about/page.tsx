import { Mail } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { PageBody, PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { profile } from "@/features/about/profile";
import { aboutStrings } from "@/features/about/strings";
import { interviewTotal } from "@/features/interview/server/catalog";
import { getPosts } from "@/features/posts/server/content";
import { policyPath } from "@/features/pro/policy";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = aboutStrings(lang);
  return pageMetadata({ locale: lang, path: "/about/", title: text.title, description: text.metaDescription, siteName: getStrings(lang).siteTitle });
}

// Giới thiệu: SteelReed là gì, cho ai, học thế nào, khác ở đâu, miễn phí và trả phí; liên hệ ở cuối; không công khai tác giả (chủ dự án 05/12/2026).
export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = aboutStrings(lang);
  const [posts, questions] = await Promise.all([getPosts(lang), interviewTotal(lang)]);

  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={text.title} lead={text.lead(posts.length, questions)} />

      <section className="mt-12" aria-labelledby="about-for">
        <h2 id="about-for" className="text-heading text-foreground">
          {text.forWhoTitle}
        </h2>
        <ul className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
          {text.forWho.map((line) => (
            <li key={line} className="px-5 py-3.5 text-lead text-foreground">
              {line}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="about-how">
        <h2 id="about-how" className="text-heading text-foreground">
          {text.howTitle}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground">{text.howLead}</p>
        <ol className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
          {text.steps.map((step, index) => (
            <li key={step.path}>
              <Link href={localePath(lang, step.path)} className="group grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-3 px-5 py-5 transition-colors hover:bg-item-hover">
                <span className="text-item text-muted-foreground tabular-nums" aria-hidden="true">
                  {index + 1}.
                </span>
                <span className="min-w-0">
                  <span className="block text-item text-foreground group-hover:text-primary">{step.title}</span>
                  <span className="mt-1 block text-desc text-muted-foreground">{step.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12" aria-labelledby="about-different">
        <h2 id="about-different" className="text-heading text-foreground">
          {text.differentTitle}
        </h2>
        <dl className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
          {text.different.map((item) => (
            <div key={item.title} className="grid gap-x-6 gap-y-1 px-5 py-3.5 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <dt className="text-item text-foreground">{item.title}</dt>
              <dd className="text-desc text-muted-foreground">{item.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12" aria-labelledby="about-free">
        <h2 id="about-free" className="text-heading text-foreground">
          {text.freeTitle}
        </h2>
        <dl className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
          {text.free.map((tier) => (
            <div key={tier.title} className="grid gap-x-6 gap-y-1 px-5 py-3.5 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <dt className="text-item text-foreground">{tier.title}</dt>
              <dd className="text-desc text-muted-foreground">{tier.body}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-desc text-muted-foreground">
          {text.noAds}{" "}
          <Link href={policyPath(lang)} className="font-semibold text-primary underline-offset-4 hover:underline">
            {text.policyLink}
          </Link>
        </p>
      </section>

      <section className="mt-12" aria-labelledby="about-name">
        <h2 id="about-name" className="text-heading text-foreground">
          {text.nameTitle}
        </h2>
        <p className="mt-2 max-w-[42rem] text-lead text-foreground">{text.nameBody}</p>
      </section>

      <section className="mt-14 border-t border-border pt-8" aria-labelledby="about-contact">
        <h2 id="about-contact" className="text-heading text-foreground">
          {text.contactTitle}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground">{text.contactBody}</p>
        <div className="mt-4">
          <Button asChild variant="outline">
            <a href={`mailto:${profile.links.email}`}>
              <Mail />
              {profile.links.email}
            </a>
          </Button>
        </div>
      </section>

    </PageBody>
  );
}
