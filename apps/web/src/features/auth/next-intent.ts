import { isGuestInterviewPath, safeNext } from "@/features/access/gate";

// Khách tới màn đăng ký / đăng nhập từ đâu, đọc từ ?next= đã qua safeNext, để màn đó nói đúng thứ khách sắp mở thay vì một
// câu chung (22/12/2026). Hàm thuần: chỉ nhận dạng đường dẫn; tên câu, tên bài, tên gói và giá do server tra
// (server/next-copy.ts), không bao giờ lấy chữ từ URL. Đích lạ → null, màn giữ câu chung như cũ.
export type NextSection = "mock" | "ai" | "reviewPr" | "incidentLabs" | "awsLabs" | "duel" | "book" | "plan" | "jd";
export type NextIntent =
  | { kind: NextSection }
  | { kind: "question"; topic: string; slug: string }
  | { kind: "post"; slug: string }
  // hasVoucher: link mang mã riêng, giá phải trả có thể khác giá đang bán.
  | { kind: "checkout"; plan: string; hasVoucher: boolean };

const SECTIONS: [prefix: string, kind: NextSection][] = [
  ["/interview/mock", "mock"],
  ["/interview/ai", "ai"],
  ["/interview/duel", "duel"],
  ["/duel", "duel"],
  ["/dau", "duel"],
  ["/review-pr", "reviewPr"],
  ["/incident-labs", "incidentLabs"],
  ["/aws-labs", "awsLabs"],
  ["/book", "book"],
  ["/me/plan", "plan"],
  ["/jd", "jd"],
];
// Ba mục thực chiến có danh sách nằm trong trang Bài tập: /project/?tab=<mục>.
const EXERCISE_TABS: Record<string, "reviewPr" | "incidentLabs" | "awsLabs"> = { "review-pr": "reviewPr", "incident-labs": "incidentLabs", "aws-labs": "awsLabs" };
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
const PLAN = /^[A-Z][A-Z0-9_]{1,31}$/;

export function nextIntent(next: string | string[] | undefined): NextIntent | null {
  const target = safeNext(Array.isArray(next) ? next[0] : next);
  if (!target) return null;
  const { pathname, searchParams } = new URL(target, "https://steelreed.com");
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "en") parts.shift();
  const path = `/${parts.join("/")}`;

  const section = SECTIONS.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  if (section) return { kind: section[1] };
  if (path === "/project") {
    const kind = EXERCISE_TABS[searchParams.get("tab") ?? ""];
    return kind ? { kind } : null;
  }
  if (path === "/me/pro" || path === "/cart") {
    const plan = searchParams.get("plan") ?? "";
    return PLAN.test(plan) ? { kind: "checkout", plan, hasVoucher: searchParams.has("voucher") } : null;
  }
  if (parts[0] === "posts" && parts.length === 2 && SLUG.test(parts[1])) return { kind: "post", slug: parts[1] };
  if (parts.length === 3 && isGuestInterviewPath(path) && SLUG.test(parts[1]) && SLUG.test(parts[2])) return { kind: "question", topic: parts[1], slug: parts[2] };
  return null;
}
