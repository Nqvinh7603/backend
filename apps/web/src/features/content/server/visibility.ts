import "server-only";
import { cacheLife } from "next/cache";
import type { ContentLang, ContentType } from "../status";
import { sourceItems } from "./source";
import { statusResolver } from "./status-map";

// Trạng thái đã tính của mọi mục một loại, một ngôn ngữ: chỉ ba danh sách slug (nhỏ), cache theo tag "content-status"
// (getStatusMap ở trong). Bộ đọc bài và câu hỏi lọc theo đây, nên mọi danh sách dựng từ chúng (thư viện, trang chủ,
// lộ trình, tìm kiếm, sách, bài tập, từ vựng, bài liên quan, Đã lưu, đếm câu hỏi…) tự bỏ mục ẩn.
// pro: mục cần Pro (access pro hoặc pro_only, sau ghi đè); proOnly: riêng pro_only (lượt thử không mở được).
export type ContentVisibility = { hidden: string[]; members: string[]; featured: string[]; pro: string[]; proOnly: string[]; version: string };

export async function contentVisibility(type: ContentType, lang: ContentLang): Promise<ContentVisibility> {
  "use cache";
  cacheLife("max");
  const [resolve, items] = await Promise.all([statusResolver(), sourceItems()]);
  const result: ContentVisibility = { hidden: [], members: [], featured: [], pro: [], proOnly: [], version: "" };
  for (const item of items) {
    if (item.type !== type || item.lang !== lang) continue;
    const status = resolve(type, item.slug, lang, item.frontmatter);
    if (status.status === "hidden") result.hidden.push(item.slug);
    else if (status.status === "members") result.members.push(item.slug);
    if (status.featured) result.featured.push(item.slug);
    if (status.access !== "free") result.pro.push(item.slug);
    if (status.access === "pro_only") result.proOnly.push(item.slug);
  }
  result.version = [result.hidden.join(","), result.members.join(","), result.featured.join(","), result.pro.join(","), result.proOnly.join(",")].join("|");
  return result;
}

export type VisibilitySets = { hidden: Set<string>; members: Set<string>; featured: Set<string>; pro: Set<string>; proOnly: Set<string>; version: string };

export async function visibilitySets(type: ContentType, lang: ContentLang): Promise<VisibilitySets> {
  const vis = await contentVisibility(type, lang);
  return { hidden: new Set(vis.hidden), members: new Set(vis.members), featured: new Set(vis.featured), pro: new Set(vis.pro), proOnly: new Set(vis.proOnly), version: vis.version };
}
