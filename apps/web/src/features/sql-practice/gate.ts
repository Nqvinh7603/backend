// URL dữ liệu của bài SQL mà proxy phải chặn theo hạng (path đã qua normalizeGatePath, không còn /en, đuôi .rsc…):
//   /practice/sql/data/<slug>      kết quả đúng + gợi ý
//   /practice/sql/solution/<slug>  lời giải
// Bài pro: chỉ Pro / quản trị bypass nhận được; người khác 403 pro_required. Trang bài (/practice/sql/<slug>) thì mở cho
// mọi thành viên: đề không phải bí mật, chỉ phần chấm và lời giải mới là của Pro.
export type SqlDataRoute = { kind: "data" | "solution"; slug: string };

export function classifySqlDataRoute(path: string): SqlDataRoute | null {
  const parts = path.split("/").filter(Boolean);
  if (parts.length !== 4 || parts[0] !== "practice" || parts[1] !== "sql") return null;
  if (parts[2] !== "data" && parts[2] !== "solution") return null;
  return { kind: parts[2], slug: parts[3] };
}
