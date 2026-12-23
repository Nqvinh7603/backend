// Form "Đăng ký nói chuyện": phần thuần, có test. Gửi qua POST /api/bug-reports với loại MENTOR (cùng giới hạn chống spam với góp ý);
// API kiểm lại tất cả và từ chối khi thiếu email.
import { isEmail, MESSAGE_MAX, MESSAGE_MIN } from "@/features/companion/feedback";
import { profileLink } from "@/features/pro/types";

export const GOAL_MIN = MESSAGE_MIN;
export const GOAL_MAX = MESSAGE_MAX;
export const HANDLE_MAX = 120;
export const LINK_MAX = 300;

export const WHEN = ["month", "quarter", "later"] as const;
export type When = (typeof WHEN)[number];
export type MentorRequest = { goal: string; when: When | null; email: string; handle: string; link: string };
export type MentorField = "goal" | "when" | "email" | "link";

// Các ô còn sai, theo thứ tự trên form (ô đầu tiên nhận con trỏ).
export function mentorProblems(form: MentorRequest): MentorField[] {
  const problems: MentorField[] = [];
  if (form.goal.trim().length < GOAL_MIN) problems.push("goal");
  if (!form.when) problems.push("when");
  if (!isEmail(form.email.trim())) problems.push("email");
  if (form.link.trim() && !isWebLink(profileLink(form.link))) problems.push("link");
  return problems;
}

function isWebLink(link: string): boolean {
  if (link.length > LINK_MAX || /\s/.test(link) || !URL.canParse(link)) return false;
  return /^[^.]+(\.[^.]+)+$/.test(new URL(link).hostname);
}

// Người đọc là quản trị, nên ba nhãn này luôn tiếng Việt, kể cả khi người gửi dùng trang tiếng Anh.
const FOR_ADMIN: Record<When, string> = { month: "Trong tháng này", quarter: "1–3 tháng tới", later: "Chưa gấp" };

export function mentorPayload(form: MentorRequest, context: { url: string; locale: string }) {
  const link = profileLink(form.link);
  const answers = [form.when && `Cần khi nào: ${FOR_ADMIN[form.when]}`, form.handle.trim() && `Nhắn tin: ${form.handle.trim()}`, link && `CV hoặc hồ sơ: ${link}`];
  return { kind: "MENTOR", message: form.goal.trim(), steps: answers.filter(Boolean).join("\n"), email: form.email.trim(), context };
}
