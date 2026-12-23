import type { Access, Visibility } from "@/features/content/status";
import type { Level } from "@/features/posts/server/content";

// Dữ liệu tối thiểu để vẽ thẻ bài viết: tên chặng đã tính sẵn trên server, nên phần này không kéo dữ liệu lộ trình hay toàn bộ
// chữ i18n vào trình duyệt. Thư viện (client) vẽ thẻ từ đúng mảng này, không nhận 180 thẻ dựng sẵn trong RSC.
export type PostCardData = {
  slug: string;
  title: string;
  description: string;
  tags: string[];
  level?: Level;
  minutes: number;
  status?: Visibility;
  access?: Access;
  stage?: { id: string; label: string };
  // Dòng đầu thẻ: tên chặng, bài ngoài lộ trình thì tên khu vực.
  topic?: string;
};
export type PostCardLabels = { minutes: string; level?: string; locked: string };
