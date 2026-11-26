"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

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
  proExpiresAt?: string | null;
};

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
type State = { user: CurrentUser | null; isLoading: boolean };

const CurrentUserContext = createContext<State>({ user: null, isLoading: true });

// Phiên đăng nhập nằm ở Spring Boot (cookie httpOnly); trình duyệt chỉ hỏi /api/me một lần cho cả khung app.
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ user: null, isLoading: true });
  useEffect(() => {
    let isCancelled = false;
    fetch("/api/me", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<MeResponse>).then(normalize) : null))
      .catch(() => null)
      .then((user) => {
        if (!isCancelled) setState({ user, isLoading: false });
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

function csrfToken() {
  return document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1];
}

export async function signOut() {
  const token = csrfToken();
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: token ? { "X-XSRF-TOKEN": decodeURIComponent(token) } : {} });
  window.location.reload();
}
