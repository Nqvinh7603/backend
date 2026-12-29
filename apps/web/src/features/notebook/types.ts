import type { TechArtId } from "@/features/interview/tech-logo";
import type { TopicArtId } from "@/features/interview/topic-art";
import type { Locale } from "@/lib/i18n";

// Sổ tay (09/12/2026, chủ dự án: "hiểu lý thuyết trước thì câu phỏng vấn mới vào"). Mỗi sổ tay là một cuốn theo mảng
// (Java core, Database, Spring…), bán riêng, mua một lần dùng trọn đời (Pro không gồm sổ tay). Mỗi trang của cuốn là một
// chủ đề con theo dáng "trang sổ": khối đánh số, chân trang Câu hỏi phỏng vấn + Ôn nhanh. Nội dung là dữ liệu có cấu trúc
// (không Markdown tự do) để trang nào cũng cùng dáng và xuất ảnh được.
//
// Chữ: `T` là cặp { vi, en }; chuỗi trần là chữ giống nhau ở hai ngôn ngữ (code, tên class, số) và không được có dấu tiếng
// Việt (test kiểm). Trong mọi chữ, `code` (dấu `) thành chữ mono.
export type PagePicture = TopicArtId | TechArtId;
export type L = { vi: string; en: string };
export type T = string | L;

// Món minh hoạ nhỏ trong một khối (tối đa một món).
export type Art =
  | { kind: "table"; head: T[]; rows: T[][] }
  // Mỗi dòng một lệnh / một câu Java hay SQL (tối đa 3 dòng), chú thích ngắn hiện như comment.
  | { kind: "code"; lines: { code: string; note?: T }[] }
  // Hộp nối mũi tên, đọc trái → phải (xuống dòng khi hẹp).
  | { kind: "flow"; steps: T[] }
  // Hộp xếp chồng, trên cùng là lớp ngoài / ưu tiên cao nhất.
  | { kind: "layers"; items: { label: T; note?: T }[] }
  // Hai cột đặt cạnh nhau, mỗi cột 2–4 ý, ý cùng hàng nói về cùng một điểm.
  | { kind: "compare"; sides: [CompareSide, CompareSide] }
  // Cây phân cấp (kế thừa, cấu trúc thư mục, B-tree): tối đa 3 tầng, 10 nút.
  | { kind: "tree"; root: TreeNode }
  // Hai bên (thread, transaction, client và server) theo thời gian từ trên xuống. `to`: mũi tên sang bên kia. `bad`: bước gây lỗi.
  | { kind: "lanes"; lanes: [T, T]; steps: { lane: 0 | 1; text: T; to?: boolean; bad?: boolean }[] }
  // Các hàng ô nhớ: bucket của HashMap, partition của Kafka, vùng heap, hàng đợi của thread pool. Hàng rỗng: items = [].
  | { kind: "slots"; rows: { label: T; items: T[] }[] }
  // Thanh ngang so độ lớn. `value` là số thật (thanh dài theo tỉ lệ với số lớn nhất), `show` là chữ hiện ở cuối thanh.
  | { kind: "bars"; bars: { label: T; value: number; show: T }[] };
type CompareSide = { name: T; items: T[] };
export type TreeNode = { label: T; note?: T; children?: TreeNode[] };

// Một khái niệm đánh số (luật của chủ dự án 09/12/2026, content.test.ts giữ):
//   key     một câu chốt nói thành tiếng được khi phỏng vấn ("HashMap = mảng bucket + list/tree, O(1) trung bình")
//   points  0–3 ý, mỗi ý một ý, ≤ 12 từ (bản vi); ưu tiên bảng / sơ đồ / code 2–3 dòng hơn câu chữ
//   hook    tuỳ chọn: mẹo nhớ (so sánh A vs B, ví von, câu vần)
export type NotebookBlock = {
  id: string;
  title: T;
  key: T;
  points: T[];
  hook?: T;
  art?: Art;
  // Khối chiếm cả hai cột: dành cho hình chính của trang (tối đa hai khối mỗi trang).
  wide?: boolean;
};

// Câu phỏng vấn ở chân trang: hỏi → một dòng đáp. `question` trỏ tới câu thật trên site (chủ đề + slug, test kiểm có file).
export type FooterQuestion = {
  q: T;
  a: T;
  question?: { topic: string; slug: string };
};

// Một trang = một chủ đề con. `topics`: id chủ đề Phỏng vấn mà trang này dạy nền (trang chủ đề Phỏng vấn dẫn về đây).
// Trang chưa viết: `soon: true` (mục lục ghi "Sắp ra"), không có khối.
export type WrittenPage = {
  id: string;
  title: L;
  topics: string[];
  soon?: false;
  // Logo hay hình vẽ ở đầu trang. Bỏ trống thì dùng hình trên bìa của cuốn.
  picture?: PagePicture;
  blocks: NotebookBlock[];
  questions: FooterQuestion[];
  recall: T[];
};
export type SoonPage = { id: string; title: L; topics: string[]; soon: true };
export type NotebookPage = WrittenPage | SoonPage;

export type Notebook = {
  // id ổn định (URL, mã đơn hàng NOTEBOOK_<ID> sau này): java-core, java-concurrency, database, spring, system-design, docker-devops, automation-testing.
  id: string;
  title: L;
  // Một câu ở trang mục lục.
  summary: L;
  // Giá mua trọn đời, VND.
  priceVnd: number;
  pages: NotebookPage[];
};

// Bản đã chọn ngôn ngữ, để render. Khối khoá (bản xem trước) chỉ còn số + tiêu đề: nội dung không rời server.
export type LocalArt =
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "code"; lines: { code: string; note?: string }[] }
  | { kind: "flow"; steps: string[] }
  | { kind: "layers"; items: { label: string; note?: string }[] }
  | { kind: "compare"; sides: { name: string; items: string[] }[] }
  | { kind: "tree"; root: LocalTreeNode }
  | { kind: "lanes"; lanes: string[]; steps: { lane: 0 | 1; text: string; to?: boolean; bad?: boolean }[] }
  | { kind: "slots"; rows: { label: string; items: string[] }[] }
  | { kind: "bars"; bars: { label: string; value: number; show: string }[] };
export type LocalTreeNode = { label: string; note?: string; children?: LocalTreeNode[] };
export type OpenBlock = {
  id: string;
  number: number;
  title: string;
  locked?: false;
  key: string;
  points: string[];
  hook?: string;
  art?: LocalArt;
  wide?: boolean;
};
export type LockedBlock = {
  id: string;
  number: number;
  title: string;
  locked: true;
};
export type LocalBlock = OpenBlock | LockedBlock;
export type LocalPage = {
  id: string;
  index: number;
  title: string;
  topics: string[];
  soon: boolean;
  picture?: PagePicture;
  blocks: LocalBlock[];
  // Trang khoá trong bản xem trước: chân trang rỗng.
  questions: { q: string; a: string; href?: string }[];
  recall: string[];
};
export type LocalNotebook = {
  id: string;
  title: string;
  summary: string;
  priceVnd: number;
  pages: LocalPage[];
  locale: Locale;
  preview: boolean;
};
