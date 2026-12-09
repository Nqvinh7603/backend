// Phần thuần của ngăn Chi tiết người dùng (person-detail-sheet.tsx): đọc ?user=, mức của dải 14 ngày, các bước onboarding,
// cách đăng nhập, và có nên mở ngăn khi bấm vào một dòng hay không.
import type { PersonDetail, PersonGrant } from "@/features/api/client";

type Params = { get(name: string): string | null };

// ?user=<id> → số nguyên dương; thiếu hay lạ (gõ tay, link cũ) thì null.
export function readUserParam(params: Params): number | null {
  const raw = params.get("user");
  if (!raw || !/^\d{1,18}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Mức 0–3 của mỗi ngày trong dải hoạt động, so với ngày nhiều nhất của chính người đó (0 = không có gì).
export function activityLevels(days: PersonDetail["activity"]): { day: string; count: number; level: 0 | 1 | 2 | 3 }[] {
  const max = Math.max(0, ...days.map((day) => day.count));
  return days.map((day) => {
    if (day.count <= 0 || max === 0) return { ...day, level: 0 };
    const ratio = day.count / max;
    return { ...day, level: ratio > 0.66 ? 3 : ratio > 0.33 ? 2 : 1 };
  });
}

export type OnboardingStep = "answer" | "code" | "simulation";

// Ba bước của checklist theo thứ tự hiện trên site; `at` null là chưa xong.
export function onboardingSteps(onboarding: PersonDetail["onboarding"]): { step: OnboardingStep; at: string | null }[] {
  return [
    { step: "answer", at: onboarding?.answerAt ?? null },
    { step: "code", at: onboarding?.codeAt ?? null },
    { step: "simulation", at: onboarding?.simulationAt ?? null },
  ];
}

export type AuthMethod = "google" | "github" | "password" | "passwordUnverified";

export function authMethods(auth: PersonDetail["account"]["auth"]): AuthMethod[] {
  const methods: AuthMethod[] = [];
  if (auth.google) methods.push("google");
  if (auth.github) methods.push("github");
  if (auth.password) methods.push(auth.passwordVerified ? "password" : "passwordUnverified");
  return methods;
}

// Bấm vào dòng mở ngăn, trừ khi bấm vào thứ tự nó đã bấm được (ô chọn vai trò, nút ⋯, link) hay vào lớp nổi của chúng:
// menu và danh sách chọn nằm trong portal, ngoài cây DOM của dòng, nhưng sự kiện React vẫn nổi lên tới dòng.
const INTERACTIVE = "button, a, input, select, textarea, label, [role=combobox], [role=menuitem], [role=option]";

export function isRowOpenClick(row: { contains(node: unknown): boolean }, target: { closest?(selector: string): unknown } | null): boolean {
  if (!target || !row.contains(target)) return false;
  return !target.closest?.(INTERACTIVE);
}

// Trạng thái một kỳ Pro trong ngăn chi tiết: đang chạy, chưa tới, đã hết, đã thu hồi (thu hồi thắng mọi thứ).
export type GrantState = "live" | "upcoming" | "ended" | "revoked";

export function grantState(grant: Pick<PersonGrant, "active" | "revokedAt" | "startsAt" | "expiresAt">, now = Date.now()): GrantState {
  if (grant.revokedAt) return "revoked";
  if (grant.active) return "live";
  return Date.parse(grant.startsAt) > now ? "upcoming" : "ended";
}
