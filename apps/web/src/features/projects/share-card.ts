import type { Locale } from "@/lib/i18n";
import { techById, techRank } from "./techs";

// Ảnh khoe stack (07/12/2026): "Dự án của tôi: Spring Boot · Kafka · Redis — 207 câu sẽ bị hỏi". Ảnh vẽ ở
// /card/stack/<lang>/<khổ>/<mã>_<mã>… bằng next/og, khoá chỉ bằng mã công nghệ; số câu máy chủ tự đếm từ ánh xạ câu
// (cùng hàm matchedKeys với tab "Câu sẽ bị hỏi"). Không bao giờ có tên dự án, tên hay email người dùng: các hàm ở đây
// chỉ nhận mã công nghệ và số, nên không có đường nào đưa dữ liệu riêng vào ảnh hay chữ chia sẻ.

export const CARD_VARIANTS = { wide: { width: 1200, height: 630 }, tall: { width: 1080, height: 1350 } } as const;
export type CardVariant = keyof typeof CARD_VARIANTS;

const SEPARATOR = "_";
const HEADLINE_MAX = 3;
export const LOGO_MAX = 6;

// Mã có trong danh mục, mỗi mã một lần, theo thứ tự hiển thị: cùng stack thì cùng URL (cache dùng chung được).
export function canonicalTechs(ids: string[]): string[] {
  return [...new Set(ids)].filter((id) => techById(id)).sort((a, b) => techRank(a) - techRank(b));
}

export function cardPath(locale: Locale, variant: CardVariant, ids: string[]): string {
  return `/card/stack/${locale}/${variant}/${canonicalTechs(ids).join(SEPARATOR)}`;
}

export function parseCardTechs(segment: string): string[] {
  return canonicalTechs(decodeURIComponent(segment).split(SEPARATOR).slice(0, 40));
}

export function isCardVariant(value: string): value is CardVariant {
  return value === "wide" || value === "tall";
}

// Công nghệ lên ảnh: có logo thương hiệu, mỗi logo một lần (Spring Boot và Spring Web chung logo lá Spring).
function withUniqueLogo(ids: string[]): string[] {
  const logos = new Set<string>();
  return canonicalTechs(ids).filter((id) => {
    const logo = techById(id)?.logo;
    if (!logo || logos.has(logo)) return false;
    logos.add(logo);
    return true;
  });
}

export function logoTechs(ids: string[]): string[] {
  return withUniqueLogo(ids).slice(0, LOGO_MAX);
}

// Dòng tên: tối đa 3 công nghệ nổi bật (có logo), không có logo nào thì lấy 3 công nghệ đầu.
export function headlineTechs(ids: string[]): string[] {
  const picked = withUniqueLogo(ids);
  return (picked.length ? picked : canonicalTechs(ids)).slice(0, HEADLINE_MAX);
}

const TEXT = {
  vi: { eyebrow: "Dự án của tôi", questions: () => "câu sẽ bị hỏi", more: (n: number) => `+${n} công nghệ`, line: (stack: string, n: number) => `Dự án của tôi: ${stack} — ${n} câu sẽ bị hỏi` },
  en: { eyebrow: "My project", questions: (n: number) => (n === 1 ? "question I will get" : "questions I will get"), more: (n: number) => `+${n} more`, line: (stack: string, n: number) => `My project: ${stack} — ${n} interview questions I will get` },
};

export type CardText = { eyebrow: string; headline: string; more: string | null; count: string; countLabel: string; site: string; shareText: string };

// Chữ trên ảnh và chữ kèm khi chia sẻ (Web Share / chép). `host` là tên miền trần (steelreed.com).
export function cardText(locale: Locale, ids: string[], count: number, host: string): CardText {
  const t = TEXT[locale];
  const all = canonicalTechs(ids);
  const names = headlineTechs(all).map((id) => techById(id)?.name ?? id);
  const rest = all.length - names.length;
  const headline = names.join(" · ");
  const safeCount = Math.max(0, Math.floor(count));
  return {
    eyebrow: t.eyebrow,
    headline,
    more: rest > 0 ? t.more(rest) : null,
    count: String(safeCount),
    countLabel: t.questions(safeCount),
    site: host,
    shareText: `${t.line(headline, safeCount)} · ${host}`,
  };
}
