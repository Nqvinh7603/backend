import { BriefcaseBusiness, Download, Globe, Mail, MapPin } from "lucide-react";
import { pageAlternates } from "@/lib/seo";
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
  return isLocale(lang) ? { title: getStrings(lang).web.menu.about, description: profile.bio[lang], alternates: pageAlternates(lang, "/about/") } : {};
}

export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const text = strings.web.about;
  const posts = new Map((await getPosts(lang)).map((post) => [post.slug, post]));

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-12">
      <div className="mx-auto grid max-w-[1140px] gap-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-14">
        {/* Cột danh tính dính bên trái: ảnh, tên, vai trò, liên kết luôn trong tầm tay khi đọc kinh nghiệm. */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Image src={profile.avatar} alt={profile.name[lang]} width={128} height={128} priority className="size-28 border border-border object-cover" />
          <h1 className="mt-5 text-[28px] leading-9 font-bold tracking-[-0.02em] text-foreground">{profile.name[lang]}</h1>
          <p className="mt-1.5 text-[16px] font-medium text-foreground">{profile.title[lang]}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[15px] text-muted-foreground">
            <MapPin className="size-4" />
            {profile.location[lang]}
          </p>
          <div className="mt-6 flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
            <Button asChild>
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
        </aside>

        <div className="min-w-0">
          <p className="max-w-3xl text-[19px] leading-8 text-foreground/90">{profile.bio[lang]}</p>

          <dl className="mt-10 grid grid-cols-2 border-y border-border sm:grid-cols-4">
            {profile.stats.map((stat, index) => (
              <div key={stat.value + stat.label.en} className={`py-5 sm:px-5 sm:first:pl-0 ${index % 2 ? "pl-5" : ""} sm:border-l sm:border-border sm:first:border-l-0`}>
                <dt className="sr-only">{stat.label[lang]}</dt>
                <dd className="text-[30px] leading-9 font-bold tracking-tight text-foreground tabular-nums">{stat.value}</dd>
                <dd className="mt-1 text-[14px] text-muted-foreground">{stat.label[lang]}</dd>
              </div>
            ))}
          </dl>

          <section className="mt-14">
            <h2 className="text-[24px] leading-8 font-bold tracking-[-0.015em] text-foreground">{text.projects}</h2>
            <p className="mt-1 text-[15px] text-muted-foreground">{text.projectsBody}</p>
            <div className="mt-5 border-t border-border">
              {profile.projects.map((project) => (
                <article key={project.name} className="grid gap-4 border-b border-border py-6 md:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="min-w-0">
                    <h3 className="text-[19px] font-semibold text-foreground">{project.name}</h3>
                    <p className="mt-0.5 flex flex-wrap gap-x-4 text-[14px] text-muted-foreground">
                      <span className="font-medium text-foreground/80">{project.company}</span>
                      <span>{project.role[lang]}</span>
                      {"team" in project && project.team ? <span>{text.team(project.team)}</span> : null}
                    </p>
                    <p className="mt-3 text-[16px] font-medium text-foreground">
                      {project.summary[lang]}
                      {"live" in project && project.live && (
                        <a href={`https://${project.live}`} target="_blank" rel="noreferrer" className="ml-2 font-normal text-primary underline-offset-4 hover:underline">
                          {project.live}
                        </a>
                      )}
                    </p>
                    <p className="mt-1.5 text-[15px] leading-7 text-muted-foreground">{project.work[lang]}</p>
                    {project.posts.length > 0 && (
                      <>
                        <p className="mt-4 text-[14px] font-medium text-muted-foreground">{text.related}</p>
                        <ul className="mt-1 flex flex-col">
                          {project.posts.flatMap((slug) => posts.get(slug) ?? []).map((post) => (
                            <li key={post.slug}>
                              <Link href={localePath(lang, `/posts/${post.slug}/`)} className="flex min-h-9 items-center text-[15px] font-medium text-primary underline-offset-4 hover:underline">
                                {post.title}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                  <ProjectLogos keys={project.logos} />
                </article>
              ))}
            </div>
          </section>

          <section className="mt-14">
            <h2 className="text-[24px] leading-8 font-bold tracking-[-0.015em] text-foreground">{text.experience}</h2>
            <ol className="mt-5 border-t border-border">
              {profile.experience.map((job) => (
                <li key={job.company} className="grid gap-x-6 gap-y-1 border-b border-border py-5 sm:grid-cols-[9rem_minmax(0,1fr)]">
                  <p className="text-[14px] text-muted-foreground tabular-nums">{job.period.endsWith("–") ? `${job.period} ${text.present}` : job.period}</p>
                  <div>
                    <h3 className="text-[17px] font-semibold text-foreground">{job.company}</h3>
                    <p className="text-[15px] text-foreground/80">{job.role[lang]}</p>
                    <p className="mt-1 text-[15px] leading-7 text-muted-foreground">{job.note[lang]}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <div className="mt-14 grid gap-12 md:grid-cols-2">
            <section>
              <h2 className="text-[24px] leading-8 font-bold tracking-[-0.015em] text-foreground">{text.skills}</h2>
              <dl className="mt-5 border-t border-border">
                {profile.skills.map((skill) => (
                  <div key={skill.group.en} className="border-b border-border py-3.5">
                    <dt className="text-[14px] font-semibold text-foreground">{skill.group[lang]}</dt>
                    <dd className="mt-1 text-[15px] leading-7 text-muted-foreground">{skill.items.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section>
              <h2 className="text-[24px] leading-8 font-bold tracking-[-0.015em] text-foreground">{text.education}</h2>
              <ul className="mt-5 border-t border-border">
                {profile.education.map((item) => (
                  <li key={item.period} className="border-b border-border py-3.5">
                    <p className="text-[14px] text-muted-foreground tabular-nums">{item.period}</p>
                    <p className="text-[15px] font-semibold text-foreground">{item.title[lang]}</p>
                  </li>
                ))}
              </ul>
              <h3 className="mt-8 text-[15px] font-semibold text-foreground">{text.openSource}</h3>
              <p className="mt-1 text-[15px] leading-7 text-muted-foreground">{profile.openSource[lang]}</p>
            </section>
          </div>

          <section className="mt-14 border-t border-border pt-6" aria-labelledby="references">
            <h2 id="references" className="text-[14px] font-semibold text-muted-foreground">
              {text.references}
            </h2>
            <p className="mt-1 max-w-[70ch] text-[14px] leading-6 text-muted-foreground">{profile.references[lang]}</p>
          </section>
        </div>
      </div>
    </div>
  );
}

function ProjectLogos({ keys }: { keys: readonly string[] }) {
  return (
    <ul className="flex shrink-0 gap-1.5 md:flex-col">
      {keys.map((key) => {
        const logo = logoByKey(key);
        if (!logo?.path) return null;
        return (
          <li key={key} title={logo.title} className="flex size-10 items-center justify-center border border-border bg-card">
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
    <Button asChild variant="outline" className="justify-start px-3.5 lg:w-full">
      <a href={href} target={href.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer">
        {icon}
        <span className="truncate max-sm:sr-only">{label}</span>
      </a>
    </Button>
  );
}
