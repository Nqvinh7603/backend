// Bộ lọc Thư viện: trạng thái nằm trong query string (?q=&stage=&area=&level=&tag=&sort=&page=) để chia sẻ link và quay lại đúng chỗ.
// Hàm thuần, chạy được cả trên server lẫn trình duyệt.
import type { PostCardData } from "@/features/posts/components/post-card-view";
import type { PostLook } from "@/features/posts/post-look";

// Một bài của Thư viện: đủ để lọc và để vẽ card ở trình duyệt (PostCardData), không gửi card dựng sẵn trong RSC.
export type LibraryPost = PostCardData & {
  area?: string;
  date: string;
  // Màu và hình của bìa (features/posts/post-look.ts).
  look: PostLook;
  // Bài nổi bật (đặt ở tab Nội dung của quản trị) lên đầu khi xếp "mới nhất".
  featured?: boolean;
};

export const SORTS = ["newest", "shortest"] as const;
export type Sort = (typeof SORTS)[number];

export type LibraryFilters = { q: string; stage: string; area: string; level: string; tag: string; sort: Sort; page: number };

export const emptyFilters: LibraryFilters = { q: "", stage: "", area: "", level: "", tag: "", sort: "newest", page: 1 };

// Mỗi trang 24 bài (chủ dự án chốt): đủ ba hàng card ở màn rộng, vẫn ngắn khi là danh sách dòng.
export const PAGE_SIZE = 24;

type Params = { get(name: string): string | null };

export function readFilters(params: Params): LibraryFilters {
  const sort = params.get("sort");
  return {
    q: params.get("q") ?? "",
    stage: params.get("stage") ?? "",
    area: params.get("area") ?? "",
    level: params.get("level") ?? "",
    tag: params.get("tag") ?? "",
    sort: (SORTS as readonly string[]).includes(sort ?? "") ? (sort as Sort) : "newest",
    page: parsePage(params.get("page")),
  };
}

// Chỉ ghi các giá trị khác mặc định, để URL gọn.
export function writeFilters(filters: LibraryFilters): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q);
  if (filters.stage) params.set("stage", filters.stage);
  if (filters.area) params.set("area", filters.area);
  if (filters.level) params.set("level", filters.level);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function hasActiveFilters(filters: LibraryFilters) {
  return Boolean(filters.q.trim() || filters.stage || filters.area || filters.level || filters.tag);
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
    if (filters.stage && post.stage?.id !== filters.stage) return false;
    if (filters.area && post.area !== filters.area) return false;
    if (filters.level && post.level !== filters.level) return false;
    if (filters.tag && !post.tags.includes(filters.tag)) return false;
    if (terms.length === 0) return true;
    const haystack = normalize(`${post.title} ${post.description} ${post.tags.join(" ")}`);
    return terms.every((term) => haystack.includes(term));
  });
  return filters.sort === "shortest"
    ? [...matches].sort((a, b) => a.minutes - b.minutes || b.date.localeCompare(a.date))
    : [...matches].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || b.date.localeCompare(a.date));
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

function parsePage(value: string | null) {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : 1;
}

// Cắt một trang từ danh sách đã lọc. Trang vượt quá số trang (link cũ, lọc bớt) thì về trang cuối.
export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * size;
  return { items: items.slice(start, start + size), page: current, pageCount, from: items.length ? start + 1 : 0, to: Math.min(start + size, items.length) };
}

// Thư viện gửi kèm trang chỉ 24 bài đầu theo thứ tự mặc định (trước đây cả ~185 bài, trang ~940 KB); toàn bộ danh sách
// (JSON tĩnh /search/library/) tải ngay sau khi trang chạy. `posts` là cả danh sách khi posts.length === total.
//   đủ danh sách          → lọc, xếp, cắt trang như thường
//   mới có trang đầu      → không lọc gì: trang đầu như thật (số trang tính theo total); có lọc / trang khác: chờ (pending)
export function libraryResults(posts: LibraryPost[], total: number, filters: LibraryFilters) {
  if (posts.length >= total) {
    const shown = applyFilters(posts, filters);
    return { ...paginate(shown, filters.page), shownCount: shown.length, isPending: false };
  }
  const isDefault = !hasActiveFilters(filters) && filters.sort === "newest" && filters.page === 1;
  if (!isDefault) return { items: [] as LibraryPost[], page: filters.page, pageCount: 1, from: 0, to: 0, shownCount: total, isPending: true };
  return { items: posts.slice(0, PAGE_SIZE), page: 1, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)), from: total ? 1 : 0, to: Math.min(PAGE_SIZE, total), shownCount: total, isPending: false };
}

// Cửa sổ số trang luôn đủ 7 ô (tính cả "…") khi có hơn 7 trang, để thanh phân trang không đổi bề rộng (evon small-controls).
export function pageWindow(page: number, pageCount: number): (number | "gap")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "gap", pageCount];
  if (page >= pageCount - 3) return [1, "gap", pageCount - 4, pageCount - 3, pageCount - 2, pageCount - 1, pageCount];
  return [1, "gap", page - 1, page, page + 1, "gap", pageCount];
}

// Bài lớn đầu trang (leadSlug) luôn ở đó; trang 1 chưa lọc thì lưới bỏ bài ấy ra để không hiện hai lần. Đang lọc, tìm hay ở trang
// sau thì lưới là đúng danh sách kết quả.
export function gridPosts<T extends { slug: string }>(items: T[], filters: LibraryFilters, leadSlug: string | undefined) {
  return filters.page > 1 || hasActiveFilters(filters) ? items : items.filter((item) => item.slug !== leadSlug);
}

// Ô chặng: chặng có bài, theo thứ tự lộ trình, kèm số bài.
export function stageCounts(posts: LibraryPost[], order: string[]) {
  const counts = new Map<string, { value: string; label: string; count: number }>();
  for (const post of posts) {
    const stage = post.stage;
    if (!stage?.id) continue;
    const entry = counts.get(stage.id) ?? { value: stage.id, label: stage.label, count: 0 };
    entry.count++;
    counts.set(stage.id, entry);
  }
  return order.flatMap((id) => counts.get(id) ?? []);
}
