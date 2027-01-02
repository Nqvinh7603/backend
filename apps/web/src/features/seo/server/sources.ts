import "server-only";
import { CHALLENGE_SLUGS } from "@/features/challenge/challenge";
import { POLICY_SLUGS } from "@/features/pro/policy";
import { COURSE_SLUGS, coursePath, type CourseSlug } from "@/features/course/gate";
import { getGroupSummaries, getPublicQuestionSlugs, getTopicSlugs } from "@/features/interview/server/catalog";
import { getStages } from "@/features/learn/server/content";
import { lessonPath } from "@/features/learn/types";
import { getAllLabs } from "@/features/labs/server/labs";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { getPosts } from "@/features/posts/server/content";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { orderedFlows } from "@/features/simulations/layout";
import { VOCAB_PATHS } from "@/features/vocab/paths";
import type { Locale } from "@/lib/i18n";
import { PRACTICE_SAMPLES } from "@/features/access/gate";
import { stages } from "@shared/data/roadmap";
import type { SitemapSource } from "../sitemap";
import { STATIC_PAGE_PATHS } from "../static-pages";

// Nguồn của sitemap, mỗi nguồn một file con (theo ngôn ngữ). Danh sách URL lấy từ dữ liệu (bài viết, bộ câu hỏi, bài tập,
// menu, tab), không viết tay. Mục cần đăng nhập vẫn khai báo ở đây: sitemap.ts lọc bằng isIndexable, nên mở khoá mục nào
// thì URL của mục đó tự vào sitemap.

// Ngày bài mới nhất: lastmod của các trang tổng hợp từ bài viết (trang chủ, thư viện, từ vựng).
async function newestPost(locale: Locale) {
  const posts = await getPosts(locale);
  return posts.reduce<string | undefined>((max, post) => {
    const value = post.updated ?? post.date;
    return !max || value > max ? value : max;
  }, undefined);
}

const posts: SitemapSource = {
  name: "posts",
  // getPosts đã bỏ bài ẩn; bài chỉ cho thành viên (features/content) cũng không vào sitemap.
  entries: async (locale) => (await getPosts(locale)).filter((post) => post.status !== "members").map((post) => ({ path: `/posts/${post.slug}/`, lastmod: post.updated ?? post.date })),
};

const interview: SitemapSource = {
  name: "interview",
  entries: async (locale) => {
    // Trang câu: chỉ câu free (khách đọc được thẻ chốt); câu pro với khách chỉ là trang khoá, không lập chỉ mục.
    const [groups, topics, open] = await Promise.all([getGroupSummaries(locale), getTopicSlugs(locale), getPublicQuestionSlugs(locale)]);
    return [{ path: "/interview/" }, ...groups.map((group) => ({ path: `/interview/${group.id}/` })), ...Object.keys(topics).flatMap((topic) => [{ path: `/interview/${topic}/` }, ...(open[topic] ?? []).map((slug) => ({ path: `/interview/${topic}/${slug}/` }))])];
  },
};

// Bài học của Lộ trình từ số 0: mở cho mọi người, chỉ những bài đã viết xong.
const learn: SitemapSource = {
  name: "learn",
  entries: async (locale) => (await getStages(locale)).flatMap((stage) => stage.lessons.map((lesson) => ({ path: lessonPath(lesson.slug) }))),
};

// Khoá học: trang giới thiệu và chương 1 (đọc trọn không cần tài khoản). Sitemap dựng lúc build, không hỏi API được, nên khoá chưa
// đăng chương nào (trang trả 404) ghi ở đây; đăng chương rồi thì xoá khỏi danh sách.
const UNPUBLISHED_COURSES: readonly CourseSlug[] = ["sql", "security", "kafka-redis", "spring-ai"];
const courses: SitemapSource = {
  name: "courses",
  entries: async () => COURSE_SLUGS.filter((slug) => !UNPUBLISHED_COURSES.includes(slug)).flatMap((slug) => [{ path: coursePath(slug) }, { path: coursePath(slug, 1) }]),
};

const vocab: SitemapSource = {
  name: "vocab",
  entries: async (locale) => {
    const lastmod = await newestPost(locale);
    return Object.values(VOCAB_PATHS).map((path) => ({ path, lastmod }));
  },
};

// Mô phỏng, bài tập (bản xem trước cho khách, features/access/gate.ts) vào sitemap; Đọc theo chương cần đăng
// nhập nên bị lọc, giữ nguồn để mở khoá là có sitemap.
const learning: SitemapSource = {
  name: "learning",
  entries: async (locale) => {
    const [labs, practice] = await Promise.all([getAllLabs(locale), getPracticeSummaries(locale)]);
    return [
      { path: "/book/" },
      ...stages.map((stage) => ({ path: `/book/${stage.id}/` })),
      { path: "/architecture/" },
      ...orderedFlows.map((flow) => ({ path: `/architecture/${flow.id}/` })),
      ...PRACTICE_SAMPLES.map((kind) => ({ path: `/practice/sample/${kind}/` })),
      { path: "/project/" },
      ...labs.map((lab) => ({ path: `/project/${lab.slug}/` })),
      ...practice.map((exercise) => ({ path: `/practice/${exercise.slug}/` })),
      ...getSqlExercises(locale).map((exercise) => ({ path: `/practice/sql/${exercise.slug}/` })),
    ];
  },
};

// Trang tĩnh: các mục menu chính (vi = path gốc), trang tác giả, điều khoản. Mục menu cần đăng nhập tự bị lọc.
const pages: SitemapSource = {
  name: "pages",
  entries: async (locale) => {
    const lastmod = await newestPost(locale);
    return STATIC_PAGE_PATHS.map((path) => ({ path, lastmod: path === "/" || path === "/posts/" ? lastmod : undefined }));
  },
};

// Thử thách hôm nay: trang đích để chia sẻ, mỗi ngôn ngữ một slug (/thu-thach/, /en/challenge/), nên không có hreflang.
const challenge: SitemapSource = {
  name: "challenge",
  entries: async (locale) => [{ path: CHALLENGE_SLUGS[locale] }],
};

const policy: SitemapSource = {
  name: "policy",
  entries: async (locale) => [{ path: POLICY_SLUGS[locale] }],
};

// Thứ tự = thứ tự trong /sitemap.xml; nguồn đứng trước giữ path trùng (Từ vựng ở menu thuộc file vocab, không thuộc pages).
export const sitemapSources: SitemapSource[] = [posts, learn, vocab, interview, courses, learning, pages, challenge, policy];
