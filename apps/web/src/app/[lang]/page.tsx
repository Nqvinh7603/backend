import { notFound } from "next/navigation";
import { Suspense } from "react";
import { authStrings } from "@/features/auth/strings";
import { VerifiedNotice } from "@/features/auth/verified-notice";
import { Hero } from "@/features/home/hero";
import { SectionHeader } from "@/features/home/section-header";
import { PostCard } from "@/features/posts/components/post-card";
import { getPosts } from "@/features/posts/server/content";
import { StageTrace } from "@/features/roadmap/stage-trace";
import type { Metadata } from "next";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { alternates: pageAlternates(lang, "/") } : {};
}

// Trang chủ (phương án A): hệ thống chạy thật ở đầu, lộ trình vẽ thành trace tám chặng, rồi bài mới.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const posts = await getPosts(lang);
  const latest = posts.slice(0, 6);

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-12">
      <div className="mx-auto max-w-[1240px]">
        <Suspense>
          <VerifiedNotice message={authStrings(lang).verified} dismissLabel={authStrings(lang).dismiss} />
        </Suspense>
        <Hero locale={lang} strings={strings} />
        <section className="mt-16 lg:mt-20">
          <SectionHeader title={strings.web.stagesTitle} body={strings.web.stagesBody} href={localePath(lang, "/roadmap/")} linkLabel={strings.web.seeRoadmap} />
          <div className="mt-6">
            <StageTrace locale={lang} strings={strings} />
          </div>
        </section>
        <section className="mt-16 lg:mt-20">
          <SectionHeader title={strings.web.latestTitle} body={strings.web.latestBody} href={localePath(lang, "/posts/")} linkLabel={strings.web.seeLibrary} />
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
            {latest.map((post) => (
              <PostCard key={post.slug} post={post} locale={lang} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
