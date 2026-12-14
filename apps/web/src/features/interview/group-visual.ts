// Hình của các nhóm Phỏng vấn (groups.ts): màu chặng lộ trình (cùng màu nền bìa bài viết, covers.ts) và logo công nghệ
// (Iconify "logos", màu thương hiệu, vẽ sẵn ra public/icons/logos/<tên>.svg bằng scripts/build-group-logos.mjs).
// Module thuần: trang chủ (ô chủ đề), trang Phỏng vấn (bìa thẻ nhóm) và test dùng chung.
import { coverTheme } from "@/features/posts/covers";

export type GroupVisual = { stage: string; color: string; logos: string[] };

// Logo đầu là logo chính (ô lớn); nhóm không có logo hợp (OOP) dùng hình nét lucide của GroupIcon.
const VISUALS: Record<string, { stage: string; logos: string[] }> = {
  java: { stage: "advanced-java", logos: ["java"] },
  oop: { stage: "java-basics", logos: [] },
  spring: { stage: "spring", logos: ["spring-icon", "hibernate"] },
  qa: { stage: "dsa", logos: ["selenium"] },
  database: { stage: "database", logos: ["postgresql", "mysql-icon"] },
  distributed: { stage: "system-design", logos: ["redis", "kafka-icon"] },
  "devops-security": { stage: "production", logos: ["docker-icon", "kubernetes", "github-actions"] },
  "ai-soft-skills": { stage: "senior-skills", logos: ["openai-icon"] },
};

// Mọi logo cần vẽ sẵn (script đọc danh sách này qua test, xem group-visual.test.ts).
export const GROUP_LOGOS = [...new Set(Object.values(VISUALS).flatMap((visual) => visual.logos))];

export function groupVisual(groupId: string): GroupVisual {
  const visual = VISUALS[groupId];
  return { stage: visual?.stage ?? "", color: coverTheme(visual?.stage).bg, logos: visual?.logos ?? [] };
}

export function groupLogoSrc(logo: string) {
  return `/icons/logos/${logo}.svg`;
}

// Nền bìa thẻ nhóm: nền chặng không chữ (màu + lưới chấm + hoạ tiết nét như bìa bài viết), vẽ sẵn bởi
// scripts/build-post-covers.mjs ra public/covers/backdrops/<chặng>.svg; nhóm lạ dùng nền mặc định.
export function groupBackdropSrc(groupId: string) {
  return `/covers/backdrops/${VISUALS[groupId]?.stage ?? "default"}.svg`;
}

// Lưới thẻ không để một thẻ lẻ trơ trọi ở hàng cuối: trả vị trí các thẻ rộng gấp đôi (chiếm 2 cột) để mọi hàng đầy.
// Dư 1 ở lưới 2 cột: thẻ đầu rộng. Lưới 3 cột: dư 2 thì thẻ cuối rộng; dư 1 thì thẻ đầu và thẻ cuối rộng (7 thẻ = 2+1 / 3 / 1+2).
// Ít thẻ hơn số cột (đang lọc tìm) thì để nguyên.
export function wideCards(count: number, columns: 2 | 3): number[] {
  const rest = count % columns;
  if (count < columns || rest === 0) return [];
  if (columns === 2) return [0];
  return rest === 2 ? [count - 1] : count >= 4 ? [0, count - 1] : [];
}

export type LevelSplit = { level: "junior" | "mid" | "senior"; count: number; percent: number };

// Thanh cấp độ một dòng: phần trăm từng cấp, cấp 0 câu vẫn giữ chỗ (0%) để nhãn dưới thanh luôn đủ ba.
export function levelSplit(levels: Record<"junior" | "mid" | "senior", number>): LevelSplit[] {
  const total = levels.junior + levels.mid + levels.senior;
  return (["junior", "mid", "senior"] as const).map((level) => ({ level, count: levels[level], percent: total ? (levels[level] / total) * 100 : 0 }));
}
