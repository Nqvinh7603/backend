import { notFound } from "next/navigation";
import { Hero } from "@/features/home/hero";
import { SectionHeader } from "@/features/home/section-header";
import { StageGrid } from "@/features/home/stage-grid";
import { PostCard } from "@/features/posts/components/post-card";
import { getPosts } from "@/features/posts/server/content";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const latest = (await getPosts(lang)).slice(0, 6);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <div className="max-w-[1600px]">
        <Hero locale={lang} strings={strings} />
        <section className="mt-16">
          <SectionHeader title={strings.web.stagesTitle} body={strings.web.stagesBody} href={localePath(lang, "/roadmap/")} linkLabel={strings.web.seeAll} />
          <div className="mt-6">
            <StageGrid locale={lang} strings={strings} />
          </div>
        </section>
        <section className="mt-16">
          <SectionHeader title={strings.web.latestTitle} body={strings.web.latestBody} />
          <div className="mt-6 scrollbar-clean -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 *:w-[80%] *:shrink-0 *:snap-start sm:mx-0 sm:grid sm:snap-none sm:overflow-visible sm:px-0 sm:pb-0 sm:*:w-auto sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
            {latest.map((post) => (
              <PostCard key={post.slug} post={post} locale={lang} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
