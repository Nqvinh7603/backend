// Vườn linh thú, phần thuần (có test): mỗi thẻ đang ôn là một cây, tới ngày ôn thì chín; ôn đúng hẹn mà nhớ thì hái được một
// phần ăn (progress/store.ts gradeCard); cho ăn thì con vật lên cấp. Không có chết, tụt cấp, trứng ngẫu nhiên hay phần trả tiền.
import { DAY_MS, isDue, startOfVnDay } from "@/features/progress/leitner";
import type { CardSchedule, Garden } from "@/features/progress/schema";

// 12 con giáp Việt Nam (Sửu là trâu, Mão là mèo, Mùi là dê) theo thứ tự Tý → Hợi, và ba con ngoài con giáp.
export const ZODIAC = ["ty", "suu", "dan", "mao", "rong", "ran", "ngo", "mui", "than", "dau", "tuat", "hoi"] as const;
export const RARE = ["lan", "rua", "phuong"] as const;
export type PetId = (typeof ZODIAC)[number] | (typeof RARE)[number];
export type Stage = "newborn" | "baby" | "adult";
export type Crop = "java" | "spring" | "sql" | "sys";
export const CROP_KINDS: readonly Crop[] = ["java", "spring", "sql", "sys"];

export function isPetId(value: string | undefined): value is PetId {
  return value !== undefined && ([...ZODIAC, ...RARE] as string[]).includes(value);
}

// Quà mở vườn: đủ cho con đầu tiên lớn lên một bậc ngay, vì cây đầu tiên ít nhất một ngày mới chín. Khoá cố định "gift" nên hai
// máy cùng mở vườn rồi gộp lại vẫn chỉ có một phần quà.
export const GIFT_MEALS = 3;
export const newGarden = (): Garden => ({ got: { gift: GIFT_MEALS }, fed: {} });

const sum = (counts: Record<string, number>) => Object.values(counts).reduce((total, count) => total + count, 0);

// Hai máy cùng cho ăn lúc mất mạng thì tổng đã ăn có thể vượt tổng đã hái: coi như hết đồ ăn, không âm.
export function foodLeft(garden: Garden | undefined): number {
  return garden ? Math.max(0, sum(garden.got) - sum(garden.fed)) : 0;
}

export function fedTotal(garden: Garden | undefined, pet: PetId): number {
  return Object.entries(garden?.fed ?? {}).reduce((total, [key, count]) => (key.endsWith(`:${pet}`) ? total + count : total), 0);
}

// Tổng phần ăn để đạt cấp 1, 2, 3…; sau cấp cuối bảng thì cứ 50 phần một cấp. Ra khỏi trứng hay ổ ở cấp 2, trưởng thành ở cấp 4.
const LEVEL_AT = [0, 3, 8, 15, 25, 40, 60, 85, 115, 150];
const LEVEL_STEP = 50;
export const BABY_LEVEL = 2;
export const ADULT_LEVEL = 4;

function levelStart(level: number) {
  const last = LEVEL_AT.length;
  return level <= last ? LEVEL_AT[level - 1] : LEVEL_AT[last - 1] + (level - last) * LEVEL_STEP;
}

// newborn: trứng hoặc con sơ sinh trong ổ, tuỳ loài (art/index.ts isEggLayer). have / need: phần ăn đã có trong cấp này và cần để lên cấp.
export type Level = { level: number; stage: Stage; have: number; need: number };

export function levelOf(fed: number): Level {
  let level = 1;
  while (levelStart(level + 1) <= fed) level += 1;
  const start = levelStart(level);
  return { level, stage: level < BABY_LEVEL ? "newborn" : level < ADULT_LEVEL ? "baby" : "adult", have: fed - start, need: levelStart(level + 1) - start };
}

export const MIN_BIRTH_YEAR = 1930;

// Con giáp theo năm sinh (năm âm lịch; sinh trước Tết thì tính năm trước, trang có ghi chú). Năm lạ: null. Năm sinh không lưu.
export function zodiacOf(year: number, currentYear: number): PetId | null {
  if (!Number.isInteger(year) || year < MIN_BIRTH_YEAR || year > currentYear) return null;
  return ZODIAC[(year + 8) % 12];
}

// growth: 0 = mầm (còn quá nửa quãng chờ), 1 = cây lớn, 2 = chín. inDays: còn mấy ngày nữa thì chín.
export type Plant = { id: string; growth: 0 | 1 | 2; inDays: number };
export type Plot = { ripe: number; growing: number; nextInDays: number | null; shown: Plant[] };

// Vườn vẽ tối đa ngần này cây: cây chín trước (chờ lâu nhất đứng đầu), rồi cây sắp chín.
export const MAX_PLANTS = 8;

export function plotOf(cards: Record<string, CardSchedule> | undefined, now: number, max = MAX_PLANTS): Plot {
  const today = startOfVnDay(now);
  const sorted = Object.entries(cards ?? {}).sort(([idA, a], [idB, b]) => a.due - b.due || (idA < idB ? -1 : 1));
  const plants = sorted.map(([id, card]): Plant => {
    if (isDue(card, now)) return { id, growth: 2, inDays: 0 };
    const inDays = Math.round((startOfVnDay(card.due) - today) / DAY_MS);
    const wait = Math.max(1, 2 ** (card.box - 1));
    return { id, growth: inDays * 2 > wait ? 0 : 1, inDays };
  });
  const ripe = plants.filter((plant) => plant.growth === 2).length;
  return { ripe, growing: plants.length - ripe, nextInDays: plants[ripe]?.inDays ?? null, shown: plants.slice(0, max) };
}

// Nhóm câu hỏi → loại cây (interview/groups.ts). Nhóm không có trong bảng ra sen.
const CROP_OF_GROUP: Record<string, Crop> = { java: "java", oop: "java", spring: "spring", qa: "spring", database: "sql" };

export function cropOfGroup(group: string | undefined): Crop {
  return CROP_OF_GROUP[group ?? ""] ?? "sys";
}

// Màu trời của vườn theo giờ máy người xem.
export function skyOf(hour: number): "day" | "dusk" | "night" {
  if (hour >= 6 && hour < 17) return "day";
  return hour >= 17 && hour < 19 ? "dusk" : "night";
}
