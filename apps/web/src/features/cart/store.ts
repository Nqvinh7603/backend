"use client";

import { useSyncExternalStore } from "react";

// Món đang nằm trong giỏ, nhớ ở trình duyệt để khách đăng nhập xong quay lại vẫn thấy. Mỗi đơn một món (API giữ một đơn mở mỗi
// người), nên thêm món khác là thay món cũ. Không lưu giá: giá luôn đọc lại từ API.
export type CartEntry = { plan?: string; notebook?: string; voucher?: string };

const KEY = "sr_cart";
const CHANGED = "sr-cart-changed";
const PLAN = /^[A-Z0-9_]{2,32}$/;
const NOTEBOOK = /^[a-z0-9-]{2,40}$/;
const VOUCHER = /^[A-Z0-9]{4,16}$/;

function clean(value: { plan?: unknown; notebook?: unknown; voucher?: unknown } | null): CartEntry | null {
  const plan = typeof value?.plan === "string" && PLAN.test(value.plan) ? value.plan : undefined;
  const notebook = !plan && typeof value?.notebook === "string" && NOTEBOOK.test(value.notebook) ? value.notebook : undefined;
  if (!plan && !notebook) return null;
  const code = typeof value?.voucher === "string" ? value.voucher.replace(/\s+/g, "").toUpperCase() : "";
  return { ...(plan ? { plan } : { notebook }), ...(VOUCHER.test(code) ? { voucher: code } : {}) };
}

export function parseCart(raw: string | null): CartEntry | null {
  if (!raw) return null;
  try {
    return clean(JSON.parse(raw) as CartEntry);
  } catch {
    return null;
  }
}

export function cartFromQuery(query: URLSearchParams): CartEntry | null {
  return clean({ plan: query.get("plan") ?? undefined, notebook: query.get("notebook") ?? undefined, voucher: query.get("voucher") ?? undefined });
}

// Trình duyệt chặn localStorage (chế độ riêng tư): giỏ vẫn chạy trong lúc trang còn mở.
let memory: string | null = null;

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function saveCart(entry: CartEntry | null) {
  memory = entry ? JSON.stringify(entry) : null;
  try {
    if (memory) window.localStorage.setItem(KEY, memory);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Giữ bản trong bộ nhớ.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// undefined: chưa đọc được (HTML dựng sẵn); chuỗi rỗng: giỏ trống.
export function useCartRaw(): string | undefined {
  return useSyncExternalStore(subscribe, () => read() ?? "", () => undefined);
}
