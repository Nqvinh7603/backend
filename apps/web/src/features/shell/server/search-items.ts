import { getInterviewTopics } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { getPosts } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { orderedFlows } from "@/features/simulations/layout";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import type { SearchItem } from "../search-filter";
import { searchDestinations } from "./destinations";

// Mục tìm của bảng tìm (⌘K): bài viết (theo chặng), chủ đề phỏng vấn, mô phỏng, bài tập, và mọi trang không có trên menu (destinations.ts). Trước đây đi kèm layout nên mọi
// trang mang theo ~38 KB; nay là JSON tĩnh /search/pages/, tải khi mở bảng lần đầu (cùng lúc với /search/questions/).
export async function buildSearchItems(locale: Locale): Promise<SearchItem[]> {
  const [posts, topics, labs] = await Promise.all([getPosts(locale), getInterviewTopics(locale), getAllLabs(locale)]);
  const strings = getStrings(locale);
  const other = locale === "vi" ? "Khác" : "Other";
  return [
    ...searchDestinations(locale),
    ...posts.map((post) => ({ title: post.title, href: localePath(locale, `/posts/${post.slug}/`), group: stageOfPost(post.slug)?.title[locale] ?? other })),
    ...topics.map((topic) => ({ title: topic.title, href: localePath(locale, `/interview/${topic.id}/`), group: strings.web.menu.interview })),
    ...orderedFlows.map((flow) => ({ title: flow.title[locale], href: localePath(locale, `/architecture/${flow.id}/`), group: strings.web.menu.simulations })),
    ...labs.map((lab) => ({ title: lab.title, href: localePath(locale, `/project/${lab.slug}/`), group: strings.web.menu.exercises })),
  ];
}
