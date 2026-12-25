"use client";

import { useEffect, useEffectEvent } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";

// Sự kiện trực tiếp (12/12/2026): một EventSource tới /api/events/stream cho cả app, chỉ khi đã đăng nhập (không mở khi
// chủ site đăng nhập hộ). SSE thay vì WebSocket: chỉ cần server → trình duyệt, đi qua rewrite /api của Next, Cloudflare
// Tunnel và cookie phiên như mọi request khác. API trả 204 khi chưa bật Redis → EventSource đóng, ở đây thử lại thưa dần
// (tối đa 5 phút), trang vẫn chạy như cũ (thanh toán vẫn hỏi 5 giây một lần). Sự kiện chỉ là tín hiệu "đọc lại", dữ liệu
// thật luôn lấy từ API.

export type LiveEventType = "order.paid" | "pro.granted" | "pro.gift" | "admin.order.created" | "admin.order.paid" | "notification";

const TYPES: LiveEventType[] = ["order.paid", "pro.granted", "pro.gift", "admin.order.created", "admin.order.paid", "notification"];

type Listener = (data: Record<string, unknown>) => void;

const listeners = new Map<LiveEventType, Set<Listener>>();

function emit(type: LiveEventType, data: Record<string, unknown>) {
  listeners.get(type)?.forEach((listener) => listener(data));
}

/** Gọi `handler` mỗi khi sự kiện `type` tới (của chính người đang đăng nhập; sự kiện quản trị theo quyền). */
export function useLiveEvent(types: LiveEventType | LiveEventType[], handler: Listener) {
  const onEvent = useEffectEvent(handler);
  const key = Array.isArray(types) ? types.join(",") : types;
  useEffect(() => {
    const list = key.split(",") as LiveEventType[];
    const listener: Listener = (data) => onEvent(data);
    list.forEach((type) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    });
    return () => list.forEach((type) => listeners.get(type)?.delete(listener));
  }, [key]);
}

/** Chờ trước lần nối lại thứ `attempt` (0 = ngay sau lỗi đầu): 1, 2, 4 … giây, tối đa 5 phút, cộng nhiễu ±20%. */
export function reconnectDelay(attempt: number, random = Math.random) {
  const base = Math.min(300_000, 1000 * 2 ** Math.min(attempt, 9));
  return Math.round(base * (0.8 + random() * 0.4));
}

const TOASTS: Record<Locale, { paid: string; granted: string; gift: string; newOrder: (code: string, plan: string) => string; orderPaid: (code: string) => string; open: string }> = {
  vi: {
    paid: "Thanh toán thành công, Pro đã mở.",
    granted: "Bạn vừa được mở Pro.",
    gift: "Quà Pro của bạn đã được kích hoạt.",
    newOrder: (code, plan) => `Đơn mới ${code}: ${plan}`,
    orderPaid: (code) => `Đơn ${code} đã thanh toán`,
    open: "Xem",
  },
  en: {
    paid: "Payment received, Pro is on.",
    granted: "You have just been given Pro.",
    gift: "Your Pro gift is now active.",
    newOrder: (code, plan) => `New order ${code}: ${plan}`,
    orderPaid: (code) => `Order ${code} paid`,
    open: "Open",
  },
};

/** Gắn một lần trong khung app: giữ kết nối và hiện thông báo nhỏ cho các sự kiện không thuộc trang nào. */
export function LiveEvents({ locale }: { locale: Locale }) {
  const { realUser } = useCurrentUser();
  const isActive = Boolean(realUser && !realUser.impersonation);
  const pathname = usePathname();
  const t = TOASTS[locale];

  const onToast = useEffectEvent((type: LiveEventType, data: Record<string, unknown>) => {
    const code = String(data.code ?? "");
    switch (type) {
      case "order.paid":
        // Trang thanh toán tự hiện màn "Pro đã mở".
        if (!pathname?.includes("/me/pro")) toast.success(t.paid);
        break;
      case "pro.granted":
        toast.success(t.granted);
        break;
      case "pro.gift":
        toast.success(t.gift);
        break;
      case "admin.order.created":
        toast(t.newOrder(code, String(data.plan ?? "")), { action: { label: t.open, onClick: () => window.location.assign(localePath(locale, "/admin/orders/")) } });
        break;
      case "admin.order.paid":
        toast.success(t.orderPaid(code));
        break;
    }
  });

  useEffect(() => {
    if (!isActive || typeof EventSource === "undefined") return;
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let isStopped = false;
    const connect = () => {
      timer = undefined;
      source = new EventSource("/api/events/stream", { withCredentials: true });
      source.addEventListener("ready", () => {
        attempt = 0;
      });
      for (const type of TYPES) {
        source.addEventListener(type, (event) => {
          let data: Record<string, unknown> = {};
          try {
            data = JSON.parse((event as MessageEvent<string>).data) as Record<string, unknown>;
          } catch {
            // dữ liệu hỏng: vẫn báo sự kiện, trang tự đọc lại từ API
          }
          emit(type, data);
          onToast(type, data);
        });
      }
      // Tự nối lại theo backoff của mình (không để EventSource dội lại mỗi 5 giây khi API tắt tính năng hay phiên hết hạn).
      source.onerror = () => {
        source?.close();
        source = null;
        if (isStopped) return;
        timer = setTimeout(connect, reconnectDelay(attempt++));
      };
    };
    // Quay lại tab mà kết nối đã rơi (điện thoại hay cắt khi ẩn): nối ngay.
    const onVisible = () => {
      if (document.visibilityState !== "visible" || source || isStopped) return;
      if (timer) clearTimeout(timer);
      connect();
    };
    connect();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      isStopped = true;
      if (timer) clearTimeout(timer);
      source?.close();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isActive]);

  return null;
}
