// Trạng thái hiển thị của bài viết và câu phỏng vấn (hàm thuần, dùng chung cho proxy, server và trang quản trị).
// Nội dung vẫn là Markdown trong Git; trạng thái đi theo thứ tự ưu tiên từng trường:
//   dòng riêng một ngôn ngữ (vi | en) → dòng chung (*) trong Postgres → frontmatter (`status:`, `featured:`, `publishAt:`) → "published".
// Có giờ đăng (publishAt) ở tương lai thì coi như ẩn tới giờ đó.
export type ContentType = "post" | "question";
export type Visibility = "published" | "hidden" | "members";
export type ContentLang = "vi" | "en";
export type StatusFields = { status?: Visibility | null; featured?: boolean | null; publishAt?: string | null };
export type OverrideRow = StatusFields & { type: ContentType; slug: string; lang: "*" | ContentLang };
// Bản đồ trạng thái từ API: chỉ những mục đã bị đổi (nhỏ). `ok: false` nghĩa là chưa lấy được (API sập, lúc build).
export type StatusMap = { version: string; catalogHash?: string | null; ok: boolean; items: Record<string, StatusFields> };
export type Resolved = { status: Visibility; featured: boolean; publishAt?: string; scheduled: boolean };

export const VISIBILITIES: Visibility[] = ["published", "hidden", "members"];
export const CONTENT_STATUS_TAG = "content-status";
export const EMPTY_STATUS_MAP: StatusMap = { version: "none", ok: false, items: {} };

export function isVisibility(value: unknown): value is Visibility {
  return value === "published" || value === "hidden" || value === "members";
}

export function statusKey(type: ContentType, slug: string, lang: "*" | ContentLang) {
  return `${type}:${slug}:${lang}`;
}

export function toStatusMap(snapshot: { version: string; catalogHash?: string | null; items: OverrideRow[] }): StatusMap {
  const items: Record<string, StatusFields> = {};
  for (const row of snapshot.items) items[statusKey(row.type, row.slug, row.lang)] = { status: row.status ?? null, featured: row.featured ?? null, publishAt: row.publishAt ?? null };
  return { version: snapshot.version, catalogHash: snapshot.catalogHash, ok: true, items };
}

// Frontmatter tuỳ chọn: status: hidden | members | published, featured: true, publishAt: 2026-12-01T08:00:00+07:00.
// Giá trị sai bị bỏ qua (coi như không ghi), để một lỗi gõ không làm vỡ build.
export function frontmatterStatus(data: Record<string, unknown>): StatusFields {
  const fields: StatusFields = {};
  if (isVisibility(data.status)) fields.status = data.status;
  if (data.featured === true) fields.featured = true;
  const at = data.publishAt instanceof Date ? data.publishAt : typeof data.publishAt === "string" ? new Date(data.publishAt) : null;
  if (at && !Number.isNaN(at.getTime())) fields.publishAt = at.toISOString();
  return fields;
}

function pick<K extends keyof StatusFields>(field: K, ...layers: (StatusFields | undefined)[]): StatusFields[K] | undefined {
  for (const layer of layers) {
    const value = layer?.[field];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

export function resolveStatus(map: StatusMap, type: ContentType, slug: string, lang: ContentLang, frontmatter: StatusFields = {}, now = Date.now()): Resolved {
  const own = map.items[statusKey(type, slug, lang)];
  const shared = map.items[statusKey(type, slug, "*")];
  const status = pick("status", own, shared, frontmatter) ?? "published";
  const featured = type === "post" && Boolean(pick("featured", own, shared, frontmatter));
  const publishAt = status === "hidden" ? undefined : pick("publishAt", own, shared, frontmatter);
  const scheduled = Boolean(publishAt && Date.parse(publishAt) > now);
  return { status: scheduled ? "hidden" : status, featured, publishAt: publishAt ?? undefined, scheduled };
}

// Danh sách (thư viện, trang chủ, lộ trình, tìm kiếm, sitemap…) bỏ mục ẩn; mục chỉ cho thành viên vẫn hiện (có ổ khoá).
export const isListed = (resolved: Resolved) => resolved.status !== "hidden";
// Máy tìm kiếm (sitemap, RSS) chỉ thấy mục công khai.
export const isPublic = (resolved: Resolved) => resolved.status === "published";

// Số giờ đăng đã tới (của bản đồ và frontmatter): tăng lên khi tới giờ, nên ghép vào version để biết lúc cần làm mới.
export function duePublishCount(map: StatusMap, frontmatter: Iterable<StatusFields>, now = Date.now()) {
  let count = 0;
  for (const fields of Object.values(map.items)) if (fields.publishAt && Date.parse(fields.publishAt) <= now) count++;
  for (const fields of frontmatter) if (fields.publishAt && Date.parse(fields.publishAt) <= now) count++;
  return count;
}

// Bài nổi bật lên đầu, giữ nguyên thứ tự còn lại (sort ổn định).
export function featuredFirst<T extends { featured?: boolean }>(items: T[]): T[] {
  return [...items].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
}
