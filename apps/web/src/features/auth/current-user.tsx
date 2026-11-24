"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type CurrentUser = { id: number; email: string; name?: string; avatarUrl?: string; role?: "OWNER" | "ADMIN" | "EDITOR" | "MEMBER"; status?: "ACTIVE" | "DISABLED" };
type State = { user: CurrentUser | null; isLoading: boolean };

const CurrentUserContext = createContext<State>({ user: null, isLoading: true });

// Phiên đăng nhập nằm ở Spring Boot (cookie httpOnly); trình duyệt chỉ hỏi /api/me một lần cho cả khung app.
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ user: null, isLoading: true });
  useEffect(() => {
    let isCancelled = false;
    fetch("/api/me", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<CurrentUser>) : null))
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
