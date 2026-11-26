import { statusKey, type ContentType, type StatusFields, type StatusMap, type Visibility } from "@/features/content/status";

// Hình dạng JSON của /api/admin/content (Spring Boot, AdminContentController).
export type ContentOverride = { lang: "*" | "vi" | "en"; status?: Visibility | null; featured?: boolean | null; publishAt?: string | null; updatedAt?: string; updatedBy?: string | null };
export type ContentRow = {
  type: ContentType;
  slug: string;
  titleVi?: string | null;
  titleEn?: string | null;
  group: string;
  groupLabel: string;
  date?: string;
  frontmatter: { status?: Visibility | null; featured: boolean; publishAt?: string | null };
  shared?: ContentOverride | null;
  languages: Partial<Record<"vi" | "en", ContentOverride>>;
};
export type ContentPage = { items: ContentRow[]; next?: string | null; total: number };
export type ContentGroup = { type: ContentType; key: string; label: string; count: number };
// Thân PUT /api/admin/content/status (ngoài danh sách mục): trường bỏ trống giữ nguyên, "inherit" về theo Markdown.
export type ContentStatusChange = { lang?: "*" | "vi" | "en"; status?: Visibility | "inherit"; featured?: boolean | "inherit"; publishAt?: string };

// Bản đồ trạng thái của một dòng, để giao diện tính trạng thái hiệu lực bằng đúng hàm của server (features/content/status).
export function rowStatusMap(row: ContentRow): StatusMap {
  const items: Record<string, StatusFields> = {};
  const add = (override: ContentOverride | null | undefined) => {
    if (override) items[statusKey(row.type, row.slug, override.lang)] = { status: override.status ?? null, featured: override.featured ?? null, publishAt: override.publishAt ?? null };
  };
  add(row.shared);
  add(row.languages.vi);
  add(row.languages.en);
  return { version: "row", ok: true, items };
}
