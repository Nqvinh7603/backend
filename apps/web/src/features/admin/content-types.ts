import { statusKey, type ContentType, type StatusFields, type StatusMap, type Visibility } from "@/features/content/status";

export type Access = "free" | "pro" | "pro_only" | "max";
export const ACCESSES: Access[] = ["free", "pro", "pro_only", "max"];
// Không ghi `access:` trong frontmatter và API chưa trả giá trị hiệu lực: câu hỏi là Pro (đóng khi không chắc), bài viết là free.
export const DEFAULT_ACCESS: Access = "pro";
export const defaultAccessOf = (type: ContentType): Access => (type === "post" ? "free" : DEFAULT_ACCESS);

// Hình dạng JSON của /api/admin/content (Spring Boot, AdminContentController).
export type ContentOverride = { lang: "*" | "vi" | "en"; status?: Visibility | null; access?: Access | null; featured?: boolean | null; publishAt?: string | null; updatedAt?: string; updatedBy?: string | null };
export type ContentRow = {
  type: ContentType;
  slug: string;
  titleVi?: string | null;
  titleEn?: string | null;
  group: string;
  groupLabel: string;
  date?: string;
  frontmatter: { status?: Visibility | null; featured: boolean; publishAt?: string | null; access?: Access | null };
  // Quyền truy cập câu hỏi (free | pro): theo frontmatter `access:`, chỉnh đè được ở đây. API có thể trả thẳng ba trường này.
  fmAccess?: Access | null;
  access?: Access | null;
  effectiveAccess?: Access | null;
  shared?: ContentOverride | null;
  languages: Partial<Record<"vi" | "en", ContentOverride>>;
};
export type ContentPage = { items: ContentRow[]; next?: string | null; total: number };
export type ContentGroup = { type: ContentType; key: string; label: string; count: number };
// Thân PUT /api/admin/content/status (ngoài danh sách mục): trường bỏ trống giữ nguyên, "inherit" về theo Markdown.
// access (chỉ câu hỏi, dùng chung hai ngôn ngữ): "free" | "pro" | "inherit" (về theo frontmatter), như status / featured.
export type ContentStatusChange = { lang?: "*" | "vi" | "en"; status?: Visibility | "inherit"; featured?: boolean | "inherit"; publishAt?: string; access?: Access | "inherit" };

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

// Quyền truy cập của một câu hỏi hay bài viết: frontmatter, chỉnh đè (null = theo frontmatter) và giá trị hiệu lực.
export function rowAccess(row: ContentRow): { fm: Access; override: Access | null; effective: Access; isOverridden: boolean } {
  const fm = row.fmAccess ?? row.frontmatter.access ?? defaultAccessOf(row.type);
  const override = row.access ?? row.shared?.access ?? null;
  const effective = row.effectiveAccess ?? override ?? fm;
  return { fm, override, effective, isOverridden: override !== null };
}
