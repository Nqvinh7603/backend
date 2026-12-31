import type { ReactNode } from "react";

// Hình phẳng của từng thông tin đơn hàng, tô theo màu của ô (--tech): giao trực tuyến, đồng hồ, lịch, vé giảm giá, đổi đơn.
export type FactArtId = "delivery" | "clock" | "calendar" | "ticket" | "change";

const MAIN = "var(--tech)";
const DEEP = "color-mix(in srgb, var(--tech) 62%, #0f1b3d)";
const PALE = "color-mix(in srgb, var(--tech) 34%, #fff)";
const PAPER = "#fff";
const line = { fill: "none", strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const ART: Record<FactArtId, ReactNode> = {
  delivery: (
    <>
      <rect x="10" y="12" width="60" height="42" rx="5" fill={DEEP} />
      <rect x="15" y="17" width="50" height="32" rx="2" fill={PAPER} />
      <path d="M22 27h20M22 36h13" stroke={PALE} {...line} />
      <path d="M4 58h72l-5 8H9z" fill={PALE} />
      <circle cx="60" cy="46" r="14" fill={MAIN} />
      <path d="M54 46l4.5 4.5 8-9" stroke={PAPER} {...line} />
    </>
  ),
  clock: (
    <>
      <circle cx="40" cy="40" r="31" fill={PALE} />
      <circle cx="40" cy="40" r="24" fill={PAPER} />
      <path d="M40 40V16a24 24 0 0 1 24 24z" fill={MAIN} />
      <path d="M40 24v16l11 7" stroke={DEEP} {...line} />
    </>
  ),
  calendar: (
    <>
      <rect x="10" y="14" width="60" height="56" rx="7" fill={PAPER} />
      <path d="M10 21a7 7 0 0 1 7-7h46a7 7 0 0 1 7 7v11H10z" fill={MAIN} />
      <path d="M25 8v12M55 8v12" stroke={DEEP} {...line} />
      <path d="M20 42h9v8h-9zM36 42h9v8h-9zM52 42h9v8h-9zM20 55h9v8h-9z" fill={PALE} />
      <path d="M36 58l5 5 11-10" stroke={DEEP} {...line} />
    </>
  ),
  ticket: (
    <>
      <path d="M6 22h68v12a7 7 0 0 0 0 14v12H6V48a7 7 0 0 0 0-14z" fill={MAIN} />
      <path d="M28 26v30" stroke={PAPER} {...line} strokeWidth={3} strokeDasharray="1 7" />
      <circle cx="43" cy="35" r="4.5" fill={PAPER} />
      <circle cx="59" cy="48" r="4.5" fill={PAPER} />
      <path d="M60 32L42 51" stroke={PAPER} {...line} />
    </>
  ),
  change: (
    <>
      <rect x="16" y="8" width="48" height="64" rx="6" fill={PAPER} />
      <rect x="16" y="8" width="48" height="13" rx="6" fill={PALE} />
      <path d="M26 31h28" stroke={PALE} {...line} />
      <path d="M52 48a13 13 0 1 0 1 9" stroke={MAIN} {...line} />
      <path d="M54 38v11H43" stroke={DEEP} {...line} />
    </>
  ),
};

export function FactArt({ art, className }: { art: FactArtId; className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true" focusable="false">
      {ART[art]}
    </svg>
  );
}

/** Điện thoại đang quét mã QR: cách trả tiền, cho người chưa quen nhìn là hiểu. */
export function ScanArt({ className, color = "#1d4ed8" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true" focusable="false">
      <rect x="18" y="4" width="44" height="72" rx="8" fill={color} />
      <rect x="22" y="12" width="36" height="54" rx="3" fill={PAPER} />
      <path d="M27 22h10v10H27zM43 22h10v10H43zM27 38h10v10H27z" fill="#0f1b3d" />
      <path d="M30 25h4v4h-4zM46 25h4v4h-4zM30 41h4v4h-4z" fill={PAPER} />
      <path d="M43 38h4v4h-4zM49 38h4v4h-4zM43 44h4v4h-4zM49 44h4v4h-4z" fill="#0f1b3d" />
      <path d="M25 57h30" stroke={color} {...line} />
    </svg>
  );
}
