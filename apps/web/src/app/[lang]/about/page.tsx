import { BriefcaseBusiness, Download, Globe, Mail, MapPin } from "lucide-react";
import { siGithub } from "simple-icons";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { profile } from "@/features/about/profile";
import { getPosts } from "@/features/posts/server/content";
import { isDarkBrand, logoByKey } from "@/features/posts/tech-logos";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.about, description: profile.bio[lang] } : {};
}

export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const text = strings.web.about;
  const posts = new Map((await getPosts(lang)).map((post) => [post.slug, post]));

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <div className="max-w-[1100px]">
        <section className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <Image src={profile.avatar} alt={profile.name[lang]} width={128} height={128} priority className="size-28 rounded-3xl object-cover shadow-card ring-4 ring-card sm:size-32" />
          <div className="min-w-0">
            <h1 className="text-[34px] leading-[40px] font-black tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[48px]">{profile.name[lang]}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-muted-foreground">
              <span className="font-semibold text-foreground">{profile.title[lang]}</span>
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4" />
                {profile.location[lang]}
              </span>
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild className="h-10 rounded-xl px-4 text-sm font-semibold">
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
          </div>
        </section>

        <p className="mt-8 max-w-3xl text-lg leading-8 text-foreground/85">{profile.bio[lang]}</p>

        <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border shadow-card ring-1 ring-black/3 sm:grid-cols-4 dark:ring-white/10">
          {profile.stats.map((stat) => (
            <div key={stat.value + stat.label.en} className="bg-card p-5">
              <dt className="sr-only">{stat.label[lang]}</dt>
              <dd className="text-3xl font-black tracking-tight text-foreground tabular-nums">{stat.value}</dd>
              <dd className="mt-1 text-sm text-muted-foreground">{stat.label[lang]}</dd>
            </div>
          ))}
        </dl>

        <section className="mt-14">
          <h2 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{text.projects}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{text.projectsBody}</p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {profile.projects.map((project) => (
              <article key={project.name} className="flex flex-col rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 dark:ring-white/10">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-foreground">{project.name}</h3>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                      <span className="font-medium text-foreground/80">{project.company}</span>
                      <span>{project.role[lang]}</span>
                      {"team" in project && project.team ? <span>{text.team(project.team)}</span> : null}
                    </p>
                  </div>
                  <ProjectLogos keys={project.logos} />
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">
                  {project.summary[lang]}
                  {"live" in project && project.live && (
                    <a href={`https://${project.live}`} target="_blank" rel="noreferrer" className="ml-2 font-normal text-primary hover:underline">
                      {project.live}
                    </a>
                  )}
                </p>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{project.work[lang]}</p>
                <div className="mt-auto pt-4">
                  <p className="border-t border-border pt-3 text-xs font-medium text-muted-foreground">{text.related}</p>
                  <ul className="mt-1 flex flex-col gap-0.5">
                    {project.posts.flatMap((slug) => posts.get(slug) ?? []).map((post) => (
                      <li key={post.slug}>
                        <Link href={localePath(lang, `/posts/${post.slug}/`)} className="-mx-2 flex min-h-9 items-center rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-primary-light">
                          {post.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section>
            <h2 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{text.experience}</h2>
            <ol className="mt-6 flex flex-col">
              {profile.experience.map((job, index) => (
                <li key={job.company} className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 pb-7 last:pb-0">
                  {index < profile.experience.length - 1 && <span className="absolute top-6 bottom-0 left-[0.6875rem] w-px bg-border-strong" aria-hidden="true" />}
                  <span className="mt-1 size-6 rounded-full border-4 border-background bg-primary shadow-card" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground tabular-nums">{job.period.endsWith("–") ? `${job.period} ${text.present}` : job.period}</p>
                    <h3 className="mt-0.5 text-base font-bold text-foreground">{job.company}</h3>
                    <p className="text-sm text-foreground/80">{job.role[lang]}</p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">{job.note[lang]}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h2 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{text.skills}</h2>
            <div className="mt-6 flex flex-col gap-5">
              {profile.skills.map((skill) => (
                <div key={skill.group.en}>
                  <h3 className="text-sm font-semibold text-foreground">{skill.group[lang]}</h3>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {skill.items.map((item) => (
                      <li key={item} className="rounded-lg bg-card px-2.5 py-1 text-sm text-foreground/85 ring-1 ring-border">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <h2 className="mt-10 text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{text.education}</h2>
            <ul className="mt-4 flex flex-col gap-3">
              {profile.education.map((item) => (
                <li key={item.period}>
                  <p className="text-xs font-medium text-muted-foreground tabular-nums">{item.period}</p>
                  <p className="text-sm font-semibold text-foreground">{item.title[lang]}</p>
                </li>
              ))}
            </ul>
            <h3 className="mt-6 text-sm font-semibold text-foreground">{text.openSource}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{profile.openSource[lang]}</p>
          </section>
        </div>
      </div>
    </div>
  );
}

function ProjectLogos({ keys }: { keys: readonly string[] }) {
  return (
    <ul className="flex shrink-0 gap-1.5">
      {keys.map((key) => {
        const logo = logoByKey(key);
        if (!logo?.path) return null;
        return (
          <li key={key} title={logo.title} className="flex size-9 items-center justify-center rounded-xl bg-background ring-1 ring-border">
            <svg viewBox="0 0 24 24" className="size-5" fill={isDarkBrand(logo.hex) ? "var(--foreground)" : `#${logo.hex}`} aria-hidden="true">
              <path d={logo.path} />
            </svg>
          </li>
        );
      })}
    </ul>
  );
}

function IconLink({ href, label, icon }: { href: string; label: string; icon: React.ReactNode }) {
  return (
    <Button asChild variant="outline" className="h-10 rounded-xl bg-card px-3.5 text-sm font-medium">
      <a href={href} target={href.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer">
        {icon}
        <span className="max-sm:sr-only">{label}</span>
      </a>
    </Button>
  );
}
