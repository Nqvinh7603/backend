"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/features/api/client";
import { GithubMark } from "@/features/auth/github-mark";
import type { Locale } from "@/lib/i18n";
import { connectOutcome, githubConnectionStrings, type ConnectOutcome } from "./github-connection-strings";

type Connections = { available: boolean; github: { username: string; avatarUrl?: string | null; linkedAt: string } | null; canDisconnect: boolean };
type Status = { kind: "idle" | "working" } | { kind: "message"; text: string; isError: boolean };

// "Kết nối GitHub" ở /me (#connections). Kết nối: POST /api/me/identities/github (có CSRF) trả URL, trình duyệt mở URL đó
// sang GitHub rồi API đưa về /me/?connect=<kết quả>#connections. Ngắt kết nối chỉ khi còn Google hoặc mật khẩu đã xác minh.
// API chưa cấu hình GitHub (available=false): không hiện gì.
export function GithubConnection({ locale }: { locale: Locale }) {
  const text = githubConnectionStrings(locale);
  const [data, setData] = useState<Connections | null>(null);
  // Vừa từ GitHub về (?connect=): báo kết quả một lần. Khối chỉ vẽ sau khi tải xong dữ liệu, nên không lệch lúc hydrate.
  const [status, setStatus] = useState<Status>(() => {
    const outcome: ConnectOutcome | null = typeof window === "undefined" ? null : connectOutcome(new URLSearchParams(window.location.search).get("connect"));
    return outcome ? { kind: "message", text: text.outcomes[outcome], isError: outcome !== "linked" } : { kind: "idle" };
  });

  useEffect(() => {
    let alive = true;
    api<Connections>("/me/identities")
      .then((value) => alive && setData(value))
      .catch(() => alive && setData(null));
    // Bỏ ?connect khỏi địa chỉ: tải lại trang không báo lại.
    const url = new URL(window.location.href);
    if (url.searchParams.has("connect")) {
      url.searchParams.delete("connect");
      window.history.replaceState(null, "", url);
    }
    return () => {
      alive = false;
    };
  }, []);

  if (!data?.available) return null;

  async function connect() {
    setStatus({ kind: "working" });
    try {
      const { url } = await api<{ url: string }>(`/me/identities/github?locale=${locale}`, { method: "POST" });
      window.location.assign(url);
    } catch (cause) {
      setStatus({ kind: "message", text: `${text.failed} ${cause instanceof Error ? cause.message : ""}`.trim(), isError: true });
    }
  }

  async function disconnect() {
    setStatus({ kind: "working" });
    try {
      await api("/me/identities/github", { method: "DELETE" });
      setData((value) => (value ? { ...value, github: null, canDisconnect: false } : value));
      setStatus({ kind: "message", text: text.disconnected, isError: false });
    } catch (cause) {
      const message = cause instanceof ApiError && cause.status === 409 ? text.onlyWayIn : `${text.failed} ${cause instanceof Error ? cause.message : ""}`.trim();
      setStatus({ kind: "message", text: message, isError: true });
    }
  }

  const linked = data.github;
  const isWorking = status.kind === "working";
  return (
    <section id="connections" className="scroll-mt-20 px-4 pb-12 sm:px-8">
      <div className="mx-auto flex max-w-[44rem] flex-col gap-4 border border-border bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-item text-foreground">{text.title}</h2>
          <p className="text-sm leading-5 text-muted-foreground">{text.hint}</p>
        </div>
        {linked ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a href={`https://github.com/${encodeURIComponent(linked.username)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-ui font-medium text-foreground underline-offset-4 hover:underline">
              {linked.avatarUrl ? (
                // Ảnh đại diện từ GitHub (avatars.githubusercontent.com), nhỏ, không cần tối ưu ảnh của Next.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={linked.avatarUrl} alt="" width={32} height={32} className="size-8 border border-border" />
              ) : (
                <GithubMark className="size-6" />
              )}
              @{linked.username}
            </a>
            <div className="flex flex-col items-end gap-1">
              <Button type="button" variant="outline" disabled={isWorking || !data.canDisconnect} onClick={disconnect}>
                {text.disconnect}
              </Button>
              {!data.canDisconnect && <p className="max-w-72 text-right text-sm leading-5 text-muted-foreground">{text.onlyWayIn}</p>}
            </div>
          </div>
        ) : (
          <Button type="button" variant="outline" className="w-fit gap-2" disabled={isWorking} onClick={connect}>
            <GithubMark className="size-4" />
            {text.connect}
          </Button>
        )}
        {status.kind === "message" && (
          <p role={status.isError ? "alert" : "status"} className={status.isError ? "text-sm text-destructive" : "text-sm text-success"}>
            {status.text}
          </p>
        )}
      </div>
    </section>
  );
}
