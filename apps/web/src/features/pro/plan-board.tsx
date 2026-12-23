"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { PlanArt, type PlanArtId } from "./plan-art";
import { TIER_COVERS, type Tier } from "./tier-covers";

// Ô trên bảng: `from` là gói mở trọn; cells là đúng ba ô của bảng so sánh, nên chữ ở đây không bao giờ lệch bảng.
export type BoardTile = { key: string; label: string; from: Tier; art: PlanArtId; href: string; cells: (boolean | string)[] };

const TEXT = {
  vi: { legend: "Chọn gói để xem gói đó mở gì", opens: "Mở", locked: "Chưa mở" },
  en: { legend: "Pick a plan to see what it opens", opens: "Open", locked: "Not open" },
};

// "Gói này mở gì": bấm một gói thì các ô của gói đó sáng màu, ô chưa mở tối đi (ghi lượt thử nếu có). Mỗi ô là link tới đúng tính năng.
export function PlanBoard({ locale, tiers, tiles, initial }: { locale: Locale; tiers: { id: Tier; name: string }[]; tiles: BoardTile[]; initial: Tier }) {
  const text = TEXT[locale];
  const [picked, setPicked] = useState<Tier | null>(null);
  const tier = picked ?? initial;
  const rank = tiers.findIndex((item) => item.id === tier);
  return (
    <div className="pb-board">
      <div role="group" aria-label={text.legend} className="pb-switch" style={{ gridTemplateColumns: `repeat(${tiers.length}, minmax(0, 1fr))` }}>
        {tiers.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === tier} onClick={() => setPicked(item.id)} data-nb-book={TIER_COVERS[item.id]}>
            {item.name}
          </button>
        ))}
      </div>
      <ul className="pb-tiles">
        {tiles.map((tile) => {
          const isOpen = tiers.findIndex((item) => item.id === tile.from) <= rank;
          const cell = tile.cells[rank];
          return (
            <li key={tile.key} data-nb-book={TIER_COVERS[tile.from]}>
              <Link href={tile.href} prefetch={false} className="pb-tile" data-off={isOpen ? undefined : true}>
                <PlanArt art={tile.art} className="pb-art" />
                <span className="pb-label">{tile.label}</span>
                <span className="pb-value">
                  {!isOpen && <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />}
                  {typeof cell === "string" ? cell : cell ? text.opens : text.locked}
                </span>
                <ArrowRight className="pb-arrow" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
