import Link from "next/link";
import { PlanArt, type PlanArtId } from "./plan-art";
import type { Tier } from "./tier-covers";

// Một thứ gói mở ra: `from` là gói mở trọn; cells là đúng các ô của bảng so sánh (Miễn phí, Pro, Max), nên chữ trên thẻ không bao giờ lệch bảng.
export type BoardTile = { key: string; label: string; from: Tier; art: PlanArtId; href: string; cells: (boolean | string)[] };

const COLUMN: Record<Tier, number> = { free: 0, pro: 1, max: 2 };

// "Gói này mở gì", nằm ngay trong thẻ của gói: ba hình, mỗi hình là link tới đúng tính năng.
export function PlanOpens({ tiles, tier }: { tiles: BoardTile[]; tier: Tier }) {
  return (
    <ul className="pp-opens">
      {tiles
        .filter((tile) => tile.from === tier)
        .map((tile) => {
          const cell = tile.cells[COLUMN[tier]];
          return (
            <li key={tile.key}>
              <Link href={tile.href} prefetch={false} className="pp-open">
                <PlanArt art={tile.art} className="pp-open-art" />
                <span className="min-w-0">
                  <span className="pp-open-label">{tile.label}</span>
                  {typeof cell === "string" && <span className="pp-open-value">{cell}</span>}
                </span>
              </Link>
            </li>
          );
        })}
    </ul>
  );
}
