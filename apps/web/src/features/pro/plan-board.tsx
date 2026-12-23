"use client";

import { ArrowRight, Check, LockKeyhole } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { PlanArt, type PlanArtId } from "./plan-art";
import { TIER_COVERS, type Tier } from "./tier-covers";

// Ô trên bảng: `from` là gói mở trọn; cells là đúng ba ô của bảng so sánh, nên chữ ở đây không bao giờ lệch bảng.
export type BoardTile = { key: string; label: string; from: Tier; art: PlanArtId; href: string; cells: (boolean | string)[] };

const TEXT = {
  vi: { legend: "Chọn gói để xem giá và những gì gói đó mở", opens: "Mở", locked: "Chưa mở", rows: { free: "Miễn phí", pro: "Pro mở thêm", max: "Pro Max mở thêm" } },
  en: { legend: "Pick a plan to see its price and what it opens", opens: "Open", locked: "Not open", rows: { free: "Free", pro: "Pro adds", max: "Pro Max adds" } },
};

// Thanh chọn gói, đứng cạnh giá: đổi cả giá, nút và các ô bên bảng.
export function PlanSwitch({ locale, tiers, tier, onPick }: { locale: Locale; tiers: { id: Tier; name: string }[]; tier: Tier; onPick: (tier: Tier) => void }) {
  return (
    <div role="group" aria-label={TEXT[locale].legend} className="pb-switch" style={{ gridTemplateColumns: `repeat(${tiers.length}, minmax(0, 1fr))` }}>
      {tiers.map((item) => (
        <button key={item.id} type="button" aria-pressed={item.id === tier} onClick={() => onPick(item.id)} data-nb-book={TIER_COVERS[item.id]}>
          {item.name}
        </button>
      ))}
    </div>
  );
}

// "Gói này mở gì": mỗi hàng ghi rõ gói mở nó. Hàng gói đang chọn chưa mở thì tối đi (ghi lượt thử nếu có). Mỗi ô là link tới đúng tính năng.
export function PlanBoard({ locale, tiers, tiles, tier }: { locale: Locale; tiers: Tier[]; tiles: BoardTile[]; tier: Tier }) {
  const text = TEXT[locale];
  const rank = tiers.indexOf(tier);
  return (
    <div className="pb-board">
      {tiers.map((from, index) => {
        const isOpen = index <= rank;
        const Mark = isOpen ? Check : LockKeyhole;
        return (
          <section key={from} aria-labelledby={`pb-row-${from}`} data-nb-book={TIER_COVERS[from]}>
            <h2 id={`pb-row-${from}`} className="pb-row">
              <Mark className="size-4 shrink-0" aria-hidden="true" />
              {text.rows[from]}
            </h2>
            <ul className="pb-tiles">
              {tiles
                .filter((tile) => tile.from === from)
                .map((tile) => {
                  const cell = tile.cells[rank];
                  return (
                    <li key={tile.key}>
                      <Link href={tile.href} prefetch={false} className="pb-tile" data-off={isOpen ? undefined : true}>
                        <PlanArt art={tile.art} className="pb-art" />
                        <span className="pb-label">{tile.label}</span>
                        <span className="pb-value">{typeof cell === "string" ? cell : cell ? text.opens : text.locked}</span>
                        <ArrowRight className="pb-arrow" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
