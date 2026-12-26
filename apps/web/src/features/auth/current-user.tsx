"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { ImpersonationInfo } from "@/features/access/impersonation";
import { parseViewAs, VIEW_AS_COOKIE, type ViewAs } from "@/features/access/view-as";
import type { MarketingFields } from "@/features/account/marketing";

export type CurrentUser = {
  id: number;
  email: string;
  name?: string;
  avatarUrl?: string;
  // Khoá vai trò (OWNER, ADMIN, EDITOR, MEMBER hoặc vai trò tuỳ chỉnh). API mới trả object {key, name, rank}; ở đây chuẩn hoá về khoá.
  role?: string;
  roleName?: string;
  roleRank?: number;
  // Quyền chi tiết (users.read, contributions.review…): giao diện nên dựa vào đây thay vì tên vai trò.
  permissions: string[];
  status?: "ACTIVE" | "DISABLED";
  hasPassword?: boolean;
  hasGoogle?: boolean;
  // Đăng ký nhận email bài mới (bản tin) và ngôn ngữ của các thư hệ thống tự gửi.
  notifyNewPosts?: boolean;
  locale?: "vi" | "en";
  // Hạng tính ở server: MEMBER hoặc PRO; bypass = quản trị xem được mọi thứ. Chỉ để vẽ giao diện: cổng thật ở proxy + API.
  tier?: "MEMBER" | "PRO";
  bypass?: boolean;
  // Pro Max đang còn (tier vẫn là PRO); quản trị bypass luôn true. API cũ không có.
  max?: boolean;
  // Đọc được câu chỉ có ở Pro Max (Max, quản trị, hay người đặt mua Pro trước 22/12/2026 và đang có Pro bất kỳ; API tính). API cũ không có.
  maxQuestions?: boolean;
  proExpiresAt?: string | null;
  // Chủ site đang đăng nhập hộ tài khoản này (features/access/impersonation.ts): dải báo trên cùng mọi trang.
  impersonation?: ImpersonationInfo | null;
  // Tính năng chưa ra mắt mà phiên này mở được (API quyết, cùng một công tắc với cổng ở proxy): chỉ để hiện mục menu.
  features?: { reviewPr?: boolean; levelTest?: boolean; incidentLabs?: boolean; awsLabs?: boolean; notebook?: boolean; course?: boolean; proMax?: boolean; aiInterview?: boolean; askOtto?: boolean; quizDuel?: boolean; petGarden?: boolean };
} & MarketingFields;

export function isProUser(user: CurrentUser | null) {
  return Boolean(user && (user.tier === "PRO" || user.bypass));
}

type MeResponse = Omit<CurrentUser, "role" | "permissions"> & { role?: string | { key: string; name?: string; rank?: number }; permissions?: string[] };

// Đọc được cả dạng cũ (role là chuỗi) lẫn dạng RBAC (role là object + permissions).
function normalize(me: MeResponse): CurrentUser {
  const role = typeof me.role === "string" ? { key: me.role } : me.role;
  return { ...me, role: role?.key, roleName: role?.name, roleRank: role?.rank, permissions: me.permissions ?? [] };
}

export function can(user: CurrentUser | null, permission: string) {
  return Boolean(user?.permissions.includes(permission));
}
// user: người dùng giao diện dùng để vẽ (đã áp "xem với vai trò" nếu quản trị đang bật); realUser: tài khoản thật đang đăng nhập.
// guestFeatures: tính năng đã ra mắt cho cả khách (chỉ hỏi khi chưa đăng nhập), vd. Kiểm tra trình độ (GET /api/level-test/enabled).
type State = { user: CurrentUser | null; realUser: CurrentUser | null; viewAs: ViewAs | null; isLoading: boolean; guestFeatures?: { levelTest?: boolean; askOtto?: boolean } };

const CurrentUserContext = createContext<State>({ user: null, realUser: null, viewAs: null, isLoading: true });

function readViewAsCookie() {
  return parseViewAs(document.cookie.match(new RegExp(`(?:^|; )${VIEW_AS_COOKIE}=([^;]+)`))?.[1]);
}

// Giao diện khớp với cổng ở proxy (features/access/view-as.ts): chỉ hạ quyền quản trị, bỏ mọi quyền quản trị khỏi giao diện.
export function viewAsUser(user: CurrentUser | null, viewAs: ViewAs | null): CurrentUser | null {
  if (!user || !viewAs || !user.bypass) return user;
  if (viewAs === "guest") return null;
  return { ...user, tier: viewAs === "member" ? "MEMBER" : "PRO", max: viewAs === "max", maxQuestions: viewAs === "max", bypass: false, permissions: [], role: "MEMBER", roleName: undefined, roleRank: undefined, features: undefined };
}

// Bật / tắt "xem với vai trò" (chỉ quản trị thấy nút): cookie 8 giờ rồi tải lại trang, để cả proxy lẫn bộ nhớ đệm phía trình duyệt
// đều dựng lại theo vai trò mới.
export function setViewAs(viewAs: ViewAs | null) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = viewAs ? `${VIEW_AS_COOKIE}=${viewAs}; Path=/; Max-Age=28800; SameSite=Lax${secure}` : `${VIEW_AS_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  location.reload();
}

// Phiên đăng nhập nằm ở Spring Boot (cookie httpOnly); trình duyệt chỉ hỏi /api/me một lần cho cả khung app.
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ user: null, realUser: null, viewAs: null, isLoading: true });
  useEffect(() => {
    let isCancelled = false;
    fetch("/api/me", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<MeResponse>).then(normalize) : null))
      .catch(() => null)
      .then((realUser) => {
        if (isCancelled) return;
        const viewAs = realUser?.bypass ? readViewAsCookie() : null;
        setState({ user: viewAsUser(realUser, viewAs), realUser, viewAs, isLoading: false });
        if (!realUser) {
          fetch("/api/level-test/enabled", { headers: { Accept: "application/json" } })
            .then((response) => (response.ok ? (response.json() as Promise<{ enabled?: boolean }>) : null))
            .catch(() => null)
            .then((body) => {
              if (!isCancelled && body?.enabled === true) setState((current) => ({ ...current, guestFeatures: { ...current.guestFeatures, levelTest: true } }));
            });
          // "Hỏi Otto" ra mắt cho mọi người: khách thấy khung chat với lời mời đăng nhập.
          fetch("/api/features/launched", { headers: { Accept: "application/json" } })
            .then((response) => (response.ok ? (response.json() as Promise<{ everyone?: string[] }>) : null))
            .catch(() => null)
            .then((body) => {
              if (!isCancelled && body?.everyone?.includes("askOtto")) setState((current) => ({ ...current, guestFeatures: { ...current.guestFeatures, askOtto: true } }));
            });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);
  return <CurrentUserContext value={state}>{children}</CurrentUserContext>;
}

export function useCurrentUser() {
  return useContext(CurrentUserContext);
}

// Tính năng chưa ra mắt mà giao diện được bày (menu, lối vào): cờ của phiên, khách thì cờ chung.
export function useFeatures() {
  const { user, guestFeatures } = useContext(CurrentUserContext);
  return user?.features ?? guestFeatures;
}

function csrfToken() {
  return document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1];
}

export async function signOut() {
  const token = csrfToken();
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: token ? { "X-XSRF-TOKEN": decodeURIComponent(token) } : {} });
  window.location.reload();
}
