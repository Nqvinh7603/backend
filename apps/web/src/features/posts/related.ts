// Bài liên quan: điểm = tag chung × 3 + cùng chặng × 2 + cùng khu vực × 1; hoà điểm thì bài mới hơn trước.
// Bài không có điểm nào không được chọn, nên danh sách có thể ngắn hơn limit.
export type RelatedCandidate = { slug: string; tags: string[]; area?: string; date: string };

export function relatedPosts<T extends RelatedCandidate>(current: RelatedCandidate, posts: T[], stageOf: (slug: string) => string | undefined, limit = 4): T[] {
  const tags = new Set(current.tags);
  const stage = stageOf(current.slug);
  return posts
    .filter((post) => post.slug !== current.slug)
    .map((post) => {
      const shared = post.tags.filter((tag) => tags.has(tag)).length;
      const score = shared * 3 + (stage && stageOf(post.slug) === stage ? 2 : 0) + (current.area && post.area === current.area ? 1 : 0);
      return { post, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date))
    .slice(0, limit)
    .map((item) => item.post);
}
