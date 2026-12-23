"use client";

import { type CSSProperties, useState } from "react";
import type { CoverId } from "@/features/notebook/notebook-cover";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { levelLabel, MIDDLE_MIN_SCORE, SENIOR_MIN_SCORE, type TestLevel } from "./scoring";
import { levelTestStrings } from "./strings";
import "@/features/notebook/book-colors.css";
import "./level-dial.css";

// Đồng hồ cấp độ (23/12/2026): nửa vòng tròn chia đúng theo thang điểm bài 20 câu (0–44 Junior, 45–74 Middle, 75–100 Senior), kim chỉ
// điểm. Trang mở đầu: bấm một cấp thì kim quay tới. Trang kết quả: kim quay từ 0 tới điểm của bạn rồi cấp độ hiện ra.
const SECTORS: { level: TestLevel; from: number; to: number; cover: CoverId }[] = [
  { level: "junior", from: 0, to: MIDDLE_MIN_SCORE, cover: "database" },
  { level: "middle", from: MIDDLE_MIN_SCORE, to: SENIOR_MIN_SCORE, cover: "java-concurrency" },
  { level: "senior", from: SENIOR_MIN_SCORE, to: 100, cover: "java-core" },
];
const OUTER = 280;
const INNER = 132;

// Điểm trên cung tại giá trị 0–100. Làm tròn để HTML server và trình duyệt ra cùng một chuỗi.
function at(value: number, radius: number) {
  const angle = Math.PI * (1 - value / 100);
  return { x: (300 + radius * Math.cos(angle)).toFixed(1), y: (300 - radius * Math.sin(angle)).toFixed(1) };
}

function sectorPath(from: number, to: number) {
  const [a, b, c, d] = [at(from, OUTER), at(to, OUTER), at(to, INNER), at(from, INNER)];
  return `M${a.x} ${a.y}A${OUTER} ${OUTER} 0 0 1 ${b.x} ${b.y}L${c.x} ${c.y}A${INNER} ${INNER} 0 0 0 ${d.x} ${d.y}Z`;
}

const middleOf = (level: TestLevel) => {
  const sector = SECTORS.find((item) => item.level === level)!;
  return (sector.from + sector.to) / 2;
};

// value: kim chỉ đâu. hasMarks: số 0–45–75–100 chỉ có nghĩa với điểm bài 20 câu.
function Dial({ level, value, hasMarks, isReveal, onPick }: { level: TestLevel | null; value: number; hasMarks: boolean; isReveal?: boolean; onPick?: (level: TestLevel) => void }) {
  return (
    <svg viewBox="0 0 668 372" className={cn("dial-svg", isReveal && "dial-reveal")} aria-hidden="true" focusable="false">
      <g transform="translate(34 16)">
      {SECTORS.map((sector) => {
        const mid = (sector.from + sector.to) / 2;
        const label = at(mid, (OUTER + INNER) / 2);
        const push = at(mid, 12);
        return (
          <g
            key={sector.level}
            data-nb-book={sector.cover}
            data-active={sector.level === level || undefined}
            className={cn("dial-sector", onPick && "cursor-pointer")}
            style={{ "--dx": `${(Number(push.x) - 300).toFixed(1)}px`, "--dy": `${(Number(push.y) - 300).toFixed(1)}px` } as CSSProperties}
            onClick={onPick && (() => onPick(sector.level))}
          >
            <path d={sectorPath(sector.from, sector.to)} />
            <text x={label.x} y={label.y} dy="9" textAnchor="middle" className="dial-name">
              {levelLabel(sector.level)}
            </text>
          </g>
        );
      })}
      {hasMarks && [0, MIDDLE_MIN_SCORE, SENIOR_MIN_SCORE, 100].map((mark) => {
        const isEnd = mark === 0 || mark === 100;
        const point = at(mark, isEnd ? (OUTER + INNER) / 2 : OUTER + 20);
        return (
          <text key={mark} x={point.x} y={point.y} dy={isEnd ? 32 : 4} textAnchor="middle" className="dial-mark">
            {mark}
          </text>
        );
      })}
      {/* Kim vẽ quanh gốc 0,0 của nhóm nên quay đúng tâm ở mọi trình duyệt. */}
      <g transform="translate(300 300)">
        <g className="dial-needle" style={{ "--turn": `${(value * 1.8 - 90).toFixed(1)}deg` } as CSSProperties}>
          <path d="M-12 0L-3 -160h6l9 160z" />
        </g>
      </g>
      <circle cx="300" cy="300" r="30" className="dial-hub" />
      </g>
    </svg>
  );
}

export function LevelPicker({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale);
  const [level, setLevel] = useState<TestLevel>("junior");
  return (
    <div className="dial-card">
      <Dial level={level} value={middleOf(level)} hasMarks onPick={setLevel} />
      <div role="group" aria-label={t.dialPick} className="dial-buttons">
        {SECTORS.map((sector) => (
          <button key={sector.level} type="button" aria-pressed={sector.level === level} data-nb-book={sector.cover} onClick={() => setLevel(sector.level)} className="dial-button press">
            {levelLabel(sector.level)}
          </button>
        ))}
      </div>
      {/* Ba câu chồng cùng một ô: khung luôn cao bằng câu dài nhất, đổi cấp không xô trang. */}
      <div className="dial-notes" aria-live="polite">
        {SECTORS.map((sector) => (
          <p key={sector.level} data-shown={sector.level === level || undefined} aria-hidden={sector.level !== level}>
            <strong>{t.dialRange(sector.from, sector.to === 100 ? 100 : sector.to - 1)}</strong> {t.levelHint[sector.level]}
          </p>
        ))}
      </div>
    </div>
  );
}

// score không có: bài thử nhanh, kim chỉ giữa vùng của cấp ước lượng.
export function LevelReveal({ level, score }: { level: TestLevel; score?: number }) {
  return <Dial level={level} value={score ?? middleOf(level)} hasMarks={score !== undefined} isReveal />;
}

// Trong lúc tải kết quả: đúng mặt đồng hồ đó, kim đứng ở 0, chữ giữ chỗ; kết quả tới thì kim quay từ đây.
export function LevelWaiting() {
  return (
    <div className="level-result" aria-hidden="true">
      <Dial level={null} value={0} hasMarks />
      <p className="level-name invisible">Middle</p>
      <p className="level-score invisible">0</p>
    </div>
  );
}
