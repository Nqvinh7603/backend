// Bài tập theo hạng (05/12/2026): Luyện code Java / "Sửa code AI" (/practice/<slug>), Luyện SQL (/practice/sql/<slug>)
// và bài dự án MiniWallet (/project/<lab>) có ba mức truy cập:
//   free      mọi thành viên
//   pro       Pro, hoặc thành viên dùng 1 lượt thử chạy code Pro (CODE, 3 bài khác nhau mỗi ngày giờ Việt Nam)
//   pro_only  bài khó nhất: chỉ Pro, không bao giờ dùng lượt thử
// Hàm thuần cho proxy: trang của thành viên đã đăng nhập (khách luôn nhận bản xem trước).
//   open    trang đầy đủ (đọc đề bài Java / SQL pro vẫn mở; chạy và chấm bị API / route dữ liệu chặn riêng)
//   trial   trang đầy đủ sau khi API trừ (hoặc thấy đã trừ hôm nay) một lượt thử; hết lượt thì như locked
//   locked  bản xem trước ở cùng URL (tên, độ khó, thẻ, một dòng tóm tắt) kèm bảng mời Pro
export type ExerciseAccessLevel = "free" | "pro" | "pro_only";
export type ExercisePageKind = "practice" | "sql" | "project";
export type ExerciseGate = "open" | "trial" | "locked";

export function exercisePageGate({ kind, access, isPro }: { kind: ExercisePageKind; access: ExerciseAccessLevel; isPro: boolean }): ExerciseGate {
  if (isPro || access === "free") return "open";
  if (access === "pro_only") return "locked";
  return kind === "project" ? "trial" : "open";
}

// Dữ liệu chấm / lời giải SQL (/practice/sql/data|solution/<slug>): free mở, pro cần Pro hoặc một lượt thử, pro_only chỉ Pro.
export function sqlDataGate({ access, isPro }: { access: ExerciseAccessLevel; isPro: boolean }): ExerciseGate {
  if (isPro || access === "free") return "open";
  return access === "pro_only" ? "locked" : "trial";
}
