import "server-only";
import type { Locale } from "@/lib/i18n";
import { AREAS, areaNames } from "@shared/lib/taxonomy";
import type { AreaOption, DeckCard } from "../deck";

// Khu vực có thẻ, theo thứ tự đi trên lộ trình (src/lib/taxonomy.ts ở gốc repo).
export function areaOptions(locale: Locale, cards: DeckCard[]): AreaOption[] {
  const present = new Set(cards.map((card) => card.area));
  return AREAS.filter((area) => present.has(area)).map((area) => ({ id: area, label: areaNames[area][locale] }));
}
