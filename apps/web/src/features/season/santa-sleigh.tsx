// Ông già Noel trên xe trượt với hai chú tuần lộc, vẽ phẳng trên lưới 272×116, mặt hướng sang phải (chiều bay).
// Cùng bảng màu đỏ, vàng với cờ và mũ của Otto; không gradient, không bóng.
const RED = "#d9342b";
const RED_DARK = "#b3261f";
const GOLD = "#f2b705";
const WHITE = "#f8fafc";
const SKIN = "#f3c9a5";
const INK = "#0f172a";
const DEER = "#a8703d";
const DEER_DARK = "#7a4f27";
const SACK = "#1e7a4c";

function Reindeer({ x, y, noseColor }: { x: number; y: number; noseColor: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g stroke={DEER_DARK} strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d="M11 6l11 8M-11 6l-11 7" />
      </g>
      <g stroke={DEER} strokeWidth="3.4" strokeLinecap="round" fill="none">
        <path d="M8 7l-3 13M-8 7l4 13" />
      </g>
      <circle cx="-20" cy="-3" r="3.2" fill={WHITE} />
      <ellipse cx="0" cy="0" rx="20" ry="8.5" fill={DEER} />
      <path d="M10-6 21-21l8 3-8 20z" fill={DEER} />
      <path d="M11-5l8 6" stroke={RED} strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="29" cy="-20.5" rx="7.5" ry="5.2" fill={DEER} />
      <path d="M24-25l-4-9m1.6 3.6-4.2-.8M27-25.5l2-9m-.8 3.6 4-1.6" stroke={DEER_DARK} strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <circle cx="36.4" cy="-20.5" r="2.4" fill={noseColor} />
      <circle cx="30.5" cy="-22.5" r="1.1" fill={INK} />
    </g>
  );
}

export function SantaSleigh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 272 116" className={className} aria-hidden="true">
      {/* Dây cương */}
      <path d="M112 62 172 58l52-8" stroke={DEER_DARK} strokeWidth="1.6" fill="none" />
      <Reindeer x={170} y={64} noseColor={INK} />
      <Reindeer x={226} y={54} noseColor={RED} />
      {/* Túi quà */}
      <path d="M30 66c-6-14 0-30 14-32 12-2 22 8 22 22v12z" fill={SACK} />
      <path d="M40 35l8-7 6 8" stroke={GOLD} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* Ông già Noel */}
      <path d="M66 74c0-16 8-26 20-26s18 10 18 26z" fill={RED} />
      <path d="M92 55q12 1 20 8" stroke={RED} strokeWidth="7.5" strokeLinecap="round" fill="none" />
      <circle cx="113" cy="63" r="4.2" fill={WHITE} />
      <circle cx="87" cy="34" r="8.5" fill={SKIN} />
      <path d="M78 35c-1 11 4 18 11 18s10-7 8-16c-3 3-6 3-9 1-3 2-7 1-10-3z" fill={WHITE} />
      <circle cx="96" cy="35.5" r="1.9" fill="#e79a86" />
      <circle cx="91" cy="31.5" r="1.2" fill={INK} />
      <path d="M77 29 96 25c-2-9-9-13-18-13L62 11c7 5 12 11 15 18z" fill={RED} />
      <path d="M77 29.5 96.5 25.5" stroke={WHITE} strokeWidth="5.2" strokeLinecap="round" />
      <circle cx="61" cy="11" r="4.4" fill={WHITE} />
      {/* Xe trượt */}
      <path d="M22 56c0 24 12 38 34 38h46c8 0 12-5 12-12V70H66c-12 0-18-6-20-16-5 6-14 7-24 2z" fill={RED_DARK} />
      <path d="M24 58c9 4 17 3 22-3 2 10 8 15 20 15h47" stroke={GOLD} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M44 94v9M94 94v9" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      <path d="M16 104h96c8 0 13-4 14-11" stroke={GOLD} strokeWidth="3.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

// Dấu nhỏ cạnh lời chào Noel: mũ đỏ viền trắng, lưới 24.
export function SantaHatMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M4 17c1-8 5-13 10.5-13 3 0 5.5 1.5 7 4.5l-5-1c1.5 3 2.5 6 2.5 9.5z" fill={RED} />
      <path d="M3.5 18h16" stroke="#cbd5e1" strokeWidth="4.8" strokeLinecap="round" />
      <path d="M3.5 18h16" stroke={WHITE} strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="21.2" cy="9.2" r="2.3" fill={WHITE} stroke="#cbd5e1" strokeWidth="0.6" />
    </svg>
  );
}
