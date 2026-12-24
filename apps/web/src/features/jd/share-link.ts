import { addDays, daysBetween, interviewDateProblem, MAX_DAYS, TARGET_LEVELS, type TargetLevel } from "@/features/plan/plan";
import { localePath, type Locale } from "@/lib/i18n";
import { JD_PATH } from "./pitch";
import { DEFAULT_DAYS, type Wanted } from "./schedule";
import { skillById, SOFT_SKILLS } from "./skills";

// Link mở lại đúng lịch: /jd/?k=<bắt buộc>&p=<ưu tiên>&l=<cấp độ>&d=<số ngày>. Chỉ có mã kỹ năng, không có chữ nào của JD. JD gọi đích
// danh một sản phẩm có câu riêng thì mã kèm tag của nó: "sql-oracle".
// Số ngày tính từ hôm người xem mở link. Link quay lại sau khi đăng ký (?next=, features/auth/post-auth.ts) thì mang thẳng ngày phỏng
// vấn (on) và save=1: người bấm "Lưu lịch này" lúc chưa có tài khoản sẽ có lịch trong tài khoản ngay, không phải dán lại JD.

export type JdLink = { wanted: Wanted[]; level: TargetLevel; date: string; isSaving: boolean };

// Gạch dưới: Threads cắt link ở dấu chấm giữa hai mã (24/12/2026: "?k=sql.java.jpa" chỉ còn "?k=sql"). Link cũ dùng dấu chấm vẫn mở được.
const SEPARATOR = "_";
const SEPARATORS = /[_.]/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function idsOf(wanted: readonly Wanted[], strength: Wanted["strength"]) {
  return wanted
    .filter((skill) => skill.strength === strength)
    .map(({ id, product }) => (product ? `${id}-${product}` : id))
    .join(SEPARATOR);
}

function skillOf(code: string): Pick<Wanted, "id" | "product"> | null {
  if (skillById(code)) return { id: code };
  const cut = code.lastIndexOf("-");
  const [id, product] = [code.slice(0, cut), code.slice(cut + 1)];
  return skillById(id)?.faces?.some((face) => face.tag === product) ? { id, product } : null;
}

function query(wanted: readonly Wanted[], level: TargetLevel, when: [string, string][]) {
  const pairs: [string, string][] = [["k", idsOf(wanted, "must")], ["p", idsOf(wanted, "plus")], ["l", level], ...when];
  return pairs.filter(([, value]) => value).map(([name, value]) => `${name}=${value}`).join("&");
}

// ref: nguồn cho bảng thống kê người đăng ký (features/acquisition), ví dụ link do thành viên chép là "jd".
export function sharePath(locale: Locale, { wanted, level, days, ref }: { wanted: readonly Wanted[]; level: TargetLevel; days: number; ref?: string }) {
  return `${localePath(locale, JD_PATH)}?${query(wanted, level, [["d", String(days)], ...(ref ? ([["ref", ref]] as [string, string][]) : [])])}`;
}

// Lịch đang xem, để trên thanh địa chỉ (use-jd-plan.ts).
export function planQuery({ wanted, level, date }: { wanted: readonly Wanted[]; level: TargetLevel; date: string }) {
  return query(wanted, level, [["on", date]]);
}

export function savePath(locale: Locale, plan: { wanted: readonly Wanted[]; level: TargetLevel; date: string }) {
  return `${localePath(locale, JD_PATH)}?${planQuery(plan)}&save=1`;
}

export function signupPath(locale: Locale, plan: { wanted: readonly Wanted[]; level: TargetLevel; date: string }, page: "signup" | "login" = "signup") {
  return `${localePath(locale, `/${page}/`)}?next=${encodeURIComponent(savePath(locale, plan))}`;
}

// Link gõ tay hay cũ: bỏ mã lạ, mã lặp; không còn kỹ năng nào thì coi như trang trắng.
export function readLink(search: string, today: string): JdLink | null {
  const params = new URLSearchParams(search);
  const seen = new Set<string>([SOFT_SKILLS]);
  const pick = (name: string, strength: Wanted["strength"]) =>
    (params.get(name) ?? "").split(SEPARATORS).flatMap((code): Wanted[] => {
      const skill = skillOf(code);
      if (!skill || seen.has(skill.id)) return [];
      seen.add(skill.id);
      return [{ ...skill, strength }];
    });
  const wanted = [...pick("k", "must"), ...pick("p", "plus")];
  if (wanted.length === 0) return null;
  const level = TARGET_LEVELS.find((item) => item === params.get("l")) ?? "middle";
  const on = params.get("on") ?? "";
  if (DAY.test(on) && !interviewDateProblem(on, today)) return { wanted, level, date: on, isSaving: params.get("save") === "1" };
  const days = Number(params.get("d"));
  const isUsable = Number.isInteger(days) && days >= 1 && days <= MAX_DAYS;
  // Ngày phỏng vấn trong link đã qua (đăng ký xong để đó vài hôm): vẫn mở lịch, nhưng chọn lại ngày rồi mới lưu.
  return { wanted, level, date: addDays(today, isUsable ? days : DEFAULT_DAYS), isSaving: false };
}

export function daysUntil(date: string, today: string) {
  return Math.min(MAX_DAYS, Math.max(1, daysBetween(today, date)));
}
