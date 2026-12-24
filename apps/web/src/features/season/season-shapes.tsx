import type { Shape } from "@/lib/occasions";

// Hình của từng dịp, vẽ trên lưới 24, tô bằng currentColor. Dùng cho mảnh rơi và dấu nhỏ cạnh lời chào.
export function SeasonShape({ shape, className }: { shape: Shape; className?: string }) {
  if (shape === "snow") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17" />
        <path d="M9.6 4.2 12 6.4l2.4-2.2M9.6 19.8l2.4-2.2 2.4 2.2M4 10.6l3.1-.9-.8-3.1M20 13.4l-3.1.9.8 3.1M4 13.4l3.1.9-.8 3.1M20 10.6l-3.1-.9.8-3.1" />
      </svg>
    );
  }
  if (shape === "star") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="m12 2 2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z" />
      </svg>
    );
  }
  if (shape === "petal") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M12 2.5c5 3.2 7.5 7 7.5 11 0 4.4-3.3 8-7.5 8s-7.5-3.6-7.5-8c0-4 2.5-7.8 7.5-11z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="7" y="3" width="10" height="18" rx="1.5" />
    </svg>
  );
}
