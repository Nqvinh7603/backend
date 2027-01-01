// Nét vẽ tay của trang sổ. SketchFilter: bộ lọc làm viền hơi run, notebook.css gọi bằng url(#nb-sketch); đặt một lần trong mỗi view có .nb-sheet.
export function SketchFilter() {
  return (
    <svg className="absolute size-0" aria-hidden focusable="false">
      <filter id="nb-sketch" x="-5%" y="-20%" width="110%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

export function SketchArrow({ to }: { to: "left" | "right" }) {
  return (
    <svg viewBox="0 0 34 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={to === "left" ? "-scale-x-100" : undefined}>
      <path d="M2 11.2c8.5-2.4 18-.4 29-1.6M23.6 3.4c2.2 2.4 4.6 4.5 7.6 6.1-3 1.7-5.5 3.9-7.3 7" />
    </svg>
  );
}

export function SketchStar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d="M5.2 21.3C7 15.4 9.6 8.6 12.3 2.6c1.9 6 4 12.2 6.7 18.2C14 17 8.2 13.2 2.6 9.7c6.3.3 12.6-.1 19-.8C16.2 12.8 10.6 17 5.2 21.3Z" />
    </svg>
  );
}
