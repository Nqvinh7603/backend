// Bộ lọc Thư viện: trạng thái nằm trong query string (?q=&area=&level=&tag=&sort=) để chia sẻ link và quay lại đúng chỗ.
// Hàm thuần, chạy được cả trên server lẫn trình duyệt.

export type LibraryPost = {
  slug: string;
  title: string;
  description: string;
  tags: string[];
  area?: string;
  level?: "junior" | "mid" | "senior";
  minutes: number;
  date: string;
};

export const SORTS = ["newest", "shortest"] as const;
export type Sort = (typeof SORTS)[number];

export type LibraryFilters = { q: string; area: string; level: string; tag: string; sort: Sort };

export const emptyFilters: LibraryFilters = { q: "", area: "", level: "", tag: "", sort: "newest" };

type Params = { get(name: string): string | null };

export function readFilters(params: Params): LibraryFilters {
  const sort = params.get("sort");
  return {
    q: params.get("q") ?? "",
    area: params.get("area") ?? "",
    level: params.get("level") ?? "",
    tag: params.get("tag") ?? "",
    sort: (SORTS as readonly string[]).includes(sort ?? "") ? (sort as Sort) : "newest",
  };
}

// Chỉ ghi các giá trị khác mặc định, để URL gọn.
export function writeFilters(filters: LibraryFilters): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q);
  if (filters.area) params.set("area", filters.area);
  if (filters.level) params.set("level", filters.level);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function hasActiveFilters(filters: LibraryFilters) {
  return Boolean(filters.q.trim() || filters.area || filters.level || filters.tag);
}

// Bỏ dấu để gõ "giao dich" vẫn ra "giao dịch".
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

export function applyFilters(posts: LibraryPost[], filters: LibraryFilters): LibraryPost[] {
  const terms = normalize(filters.q).split(/\s+/).filter(Boolean);
  const matches = posts.filter((post) => {
    if (filters.area && post.area !== filters.area) return false;
    if (filters.level && post.level !== filters.level) return false;
    if (filters.tag && !post.tags.includes(filters.tag)) return false;
    if (terms.length === 0) return true;
    const haystack = normalize(`${post.title} ${post.description} ${post.tags.join(" ")}`);
    return terms.every((term) => haystack.includes(term));
  });
  return filters.sort === "shortest"
    ? [...matches].sort((a, b) => a.minutes - b.minutes || b.date.localeCompare(a.date))
    : [...matches].sort((a, b) => b.date.localeCompare(a.date));
}

// Tag trong bộ lọc: chỉ tag có từ hai bài trở lên (tag một bài tìm bằng ô tìm kiếm), nhiều bài xếp trước.
export function popularTags(posts: LibraryPost[], minCount = 2) {
  const counts = new Map<string, number>();
  for (const post of posts) for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts]
    .filter(([, count]) => count >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }));
}
