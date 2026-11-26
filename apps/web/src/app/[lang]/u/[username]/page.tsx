import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { interviewTotal } from "@/features/interview/server/catalog";
import { PublicProfileView } from "@/features/profile/public-profile";
import { getPublicProfile } from "@/features/profile/server/profile";
import { profileSummary } from "@/features/profile/summary";
import { getPosts } from "@/features/posts/server/content";
import { stages } from "@/features/roadmap/stages";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// Hồ sơ học công khai (người dùng tự bật). Không dựng sẵn hồ sơ nào lúc build: Cache Components cần ít nhất một tham số,
// nên dựng một tên không hợp lệ (luôn 404). Hồ sơ thật render lần đầu khi có người mở, rồi cache một phút (getPublicProfile);
// chờ render xong mới trả, nên hồ sơ riêng tư / không có là HTTP 404 thật.
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ username: "_" }];
}

// Hồ sơ công khai được lập chỉ mục (người dùng tự bật công khai; riêng tư thì trang là 404 nên không có gì để lập).
// Không vào sitemap: danh sách đổi theo người dùng, sitemap dựng lúc build. Ảnh chia sẻ là mẫu tĩnh public/og/profile-<lang>.png.
export async function generateMetadata({ params }: PageProps<"/[lang]/u/[username]">): Promise<Metadata> {
  const { lang, username } = await params;
  if (!isLocale(lang)) return {};
  const profile = await getPublicProfile(username.toLowerCase());
  if (!profile) return { robots: { index: false } };
  const name = profile.name ?? profile.username;
  const title = lang === "vi" ? `${name} học backend` : `${name} learning backend`;
  const description = lang === "vi" ? `Hồ sơ học trên SteelReed: chuỗi ${profile.stats.streak} ngày, ${profile.stats.questionsLearned} câu phỏng vấn đã học.` : `Learning profile on SteelReed: ${profile.stats.streak}-day streak, ${profile.stats.questionsLearned} interview questions learned.`;
  const meta = pageMetadata({ locale: lang, path: `/u/${profile.username}/`, title, description, siteName: getStrings(lang).siteTitle, image: { url: `/og/profile-${lang}.png`, alt: title } });
  return { ...meta, robots: { index: true, follow: true }, openGraph: { ...meta.openGraph, type: "profile", username: profile.username } };
}

export default async function ProfilePage({ params }: PageProps<"/[lang]/u/[username]">) {
  const { lang, username } = await params;
  if (!isLocale(lang)) notFound();
  const profile = await getPublicProfile(username.toLowerCase());
  if (!profile) notFound();
  const [posts, questionTotal] = await Promise.all([getPosts(lang), interviewTotal(lang)]);
  const existing = new Set(posts.map((post) => post.slug));
  const catalog = stages.map((stage) => ({ id: stage.id, title: stage.title[lang].replace(/^\d+\.\s*/, ""), posts: [...new Set(stage.nodes.flatMap((node) => node.posts))].filter((slug) => existing.has(slug)) }));
  return (
    <PageBody className="max-w-[44rem]">
      <PublicProfileView locale={lang} profile={profile} summary={profileSummary(profile.stats, catalog, questionTotal)} />
    </PageBody>
  );
}
