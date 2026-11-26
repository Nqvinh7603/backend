import { ArrowRight, BriefcaseBusiness, Download, Globe, Mail } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { personJsonLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/json-ld";
import { PageBody, PageHeader } from "@/components/page-header";
import { siteAuthor } from "@/features/seo/author";
import { siGithub } from "simple-icons";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { profile } from "@/features/about/profile";
import { aboutStrings } from "@/features/about/strings";
import { interviewTotal } from "@/features/interview/server/catalog";
import { getPosts } from "@/features/posts/server/content";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = aboutStrings(lang);
  return pageMetadata({ locale: lang, path: "/about/", title: text.title, description: text.metaDescription, siteName: getStrings(lang).siteTitle });
}

// Giới thiệu: SteelReed là gì, cho ai, học thế nào, khác ở đâu, miễn phí; người xây dựng ở cuối, kín đáo (chủ dự án 26/11/2026).
export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = aboutStrings(lang);
  const [posts, questions] = await Promise.all([getPosts(lang), interviewTotal(lang)]);

  return (
    <PageBody className="max-w-[52rem]">
      <JsonLd data={personJsonLd(lang, siteAuthor(lang))} />
      <PageHeader title={text.title} lead={text.lead(posts.length, questions)} />

      <section className="mt-12" aria-labelledby="about-for">
        <h2 id="about-for" className="text-heading text-foreground">
          {text.forWhoTitle}
        </h2>
        <ul className="mt-4 border-y border-border divide-y divide-border">
          {text.forWho.map((line) => (
            <li key={line} className="py-3.5 text-lead text-foreground">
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
        <ol className="mt-4 border-y border-border divide-y divide-border">
          {text.steps.map((step, index) => (
            <li key={step.path}>
              <Link href={localePath(lang, step.path)} className="group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-start gap-4 py-5 transition-colors hover:bg-item-hover sm:px-2">
                <span className="flex size-10 items-center justify-center bg-primary text-item text-primary-foreground tabular-nums" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-item text-foreground">{step.title}</span>
                  <span className="mt-1 block text-desc text-muted-foreground">{step.body}</span>
                </span>
                <ArrowRight className="mt-2.5 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-label={text.open} />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12" aria-labelledby="about-different">
        <h2 id="about-different" className="text-heading text-foreground">
          {text.differentTitle}
        </h2>
        <dl className="mt-4 grid border-y border-border sm:grid-cols-3">
          {text.different.map((item) => (
            <div key={item.title} className="border-b border-border py-5 last:border-b-0 sm:border-b-0 sm:border-l sm:px-5 sm:first:border-l-0 sm:first:pl-0">
              <dt className="text-item text-foreground">{item.title}</dt>
              <dd className="mt-1 text-desc text-muted-foreground">{item.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12" aria-labelledby="about-free">
        <h2 id="about-free" className="text-heading text-foreground">
          {text.freeTitle}
        </h2>
        <p className="mt-3 max-w-[70ch] text-lead text-foreground">{text.free}</p>
      </section>

      <section className="mt-14 border-t border-border pt-8" aria-labelledby="about-built-by">
        <h2 id="about-built-by" className="text-heading text-foreground">
          {text.builtByTitle}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground">{text.builtBy}</p>
        <div className="mt-5 flex items-start gap-4">
          <Image src={profile.avatar} alt="" width={56} height={56} className="size-14 shrink-0 rounded-full border border-border object-cover" />
          <div className="min-w-0">
            <p className="text-item text-foreground">{profile.name[lang]}</p>
            <p className="text-ui text-muted-foreground">
              {profile.title[lang]}, {profile.location[lang]}
            </p>
            <p className="mt-3 max-w-[70ch] text-desc text-foreground">{profile.bio[lang]}</p>
          </div>
        </div>

        <h3 className="mt-8 text-subhead text-foreground">{text.experience}</h3>
        <ol className="mt-3 border-y border-border divide-y divide-border">
          {profile.experience.map((job) => (
            <li key={job.company} className="grid gap-x-6 gap-y-0.5 py-3.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <p className="text-meta text-muted-foreground tabular-nums">{job.period.endsWith("–") ? `${job.period} ${text.present}` : job.period}</p>
              <p className="flex flex-wrap gap-x-3 text-ui">
                <span className="font-semibold text-foreground">{job.company}</span>
                <span className="text-muted-foreground">{job.role[lang]}</span>
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href={profile.links.cv[lang]} target="_blank" rel="noreferrer">
              <Download />
              {text.cv}
            </a>
          </Button>
          <IconLink href={profile.links.portfolio[lang]} label={text.portfolio} icon={<Globe />} />
          <IconLink href={profile.links.github} label="GitHub" icon={<svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true"><path d={siGithub.path} /></svg>} />
          <IconLink href={profile.links.linkedin} label="LinkedIn" icon={<BriefcaseBusiness />} />
          <IconLink href={`mailto:${profile.links.email}`} label={profile.links.email} icon={<Mail />} />
        </div>
      </section>

      <section className="mt-14 border-t border-border pt-6" aria-labelledby="references">
        <h2 id="references" className="text-label text-muted-foreground">
          {text.references}
        </h2>
        <p className="mt-1 max-w-[70ch] text-desc text-muted-foreground">{profile.references[lang]}</p>
      </section>
    </PageBody>
  );
}

function IconLink({ href, label, icon }: { href: string; label: string; icon: React.ReactNode }) {
  return (
    <Button asChild variant="outline" className="px-3.5">
      <a href={href} target={href.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer">
        {icon}
        <span className="truncate">{label}</span>
      </a>
    </Button>
  );
}
