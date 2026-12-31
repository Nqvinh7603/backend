import type { Locale } from "@/lib/i18n";

// Một khoá học khai báo ở một file trong thư mục này: chữ trên trang giới thiệu, các phần, hình và ví dụ thật.
// Thêm khoá: thêm một file, thêm vào COURSES (catalog/index.ts) và COURSE_SLUGS (gate.ts). Trang danh sách, trang giới thiệu,
// trang đọc và sitemap tự nhận. Giá, tên chương, số giờ đọc từ API, không viết ở đây.
export type CoursePart = { from: number; to: number; title: string; logos: CourseLogo[] };
// file: tên tệp trong public/icons/logos. color: màu của hãng, chỉ dùng cho tint của khoá.
export type CourseLogo = { file: string; label: string; color: string };

export type ProductFigure =
  | { kind: "image"; light: string; dark: string; width: number; height: number; alt: string; caption: string }
  | { kind: "terminal"; title: string; text: string; caption: string }
  | { kind: "table"; title: string; head: string[]; rows: string[][]; caption: string };

export type CourseContent = {
  metaTitle: string;
  metaDescription: string;
  title: string;
  lead: string;
  // Một câu trên thẻ ở trang danh sách.
  pitch: string;
  parts: CoursePart[];
  // Màu nền rất nhạt của hình khoá học, lấy từ một công nghệ trong khoá. Mỗi khoá một màu khác nhau để phân biệt trong danh sách.
  tint: string;
  outcome: { title: string; body: string }[];
  // place: hình nằm trong mục "Học xong làm được gì" hay "Cách học một chương".
  product?: { place: "outcome" | "how"; title: string; lead: string; figures: ProductFigure[] };
  steps: { title: string; body: string }[];
  needs: { title: string; body: string }[];
  includes: string[];
  files: { starter: string; solution: string };
};

export type CourseEntry = Record<Locale, CourseContent>;
