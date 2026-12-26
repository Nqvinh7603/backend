import { addDays, type TargetLevel } from "@/features/plan/plan";
import type { Locale } from "@/lib/i18n";
import type { FoundSkill, Strength } from "./read-jd";
import { productNamed, SKILLS, skillRank, SOFT_SKILLS } from "./skills";

// Xếp câu hỏi thành lịch ôn từng ngày (23/12/2026). Hàm thuần, không ngẫu nhiên: cùng kỹ năng, cấp độ và số ngày luôn ra cùng một
// lịch, nên link chia sẻ chỉ cần mang mấy thứ đó. Luật:
//   - Còn ít ngày thì mỗi ngày nhiều câu hơn: 12 câu (1–2 ngày), 8 câu (3–5 ngày), 6 câu (từ 6 ngày). Tối đa 180 câu.
//   - Phát câu theo vòng: vòng lẻ mỗi kỹ năng bắt buộc một câu, vòng chẵn thêm mỗi kỹ năng ưu tiên một câu. Vậy bắt buộc được gấp
//     đôi, và lịch chỉ còn một ngày vẫn chạm đủ các kỹ năng bắt buộc trước khi hỏi sâu.
//   - Trong một kỹ năng: theo cấp độ (LEVEL_TURNS), câu hay hỏi trước câu mở rộng, rồi câu miễn phí trước. Một câu chỉ xuất hiện một lần.
//   - Câu riêng của một sản phẩm (Oracle) chỉ có mặt khi JD gọi đích danh nó, và khi đó cứ hai câu của kỹ năng ấy có một câu như vậy.
//   - Thứ tự học: bắt buộc trước ưu tiên, nền trước (thứ tự ở skills.ts), dễ trước khó. Vài câu giới thiệu, tình huống ở cuối.
//   - Chia ngày đều nhau, làm tròn lên, giống API (StudyPlanRules) để lịch lưu vào tài khoản khớp với lịch trên trang.

export type LevelKey = "j" | "m" | "s";
// tier "x": câu mở rộng. senior: câu mở rộng cấp Senior của kỹ năng rộng, chỉ lịch Senior lấy. Câu nào được vào kỹ năng nào thì scripts/build-jd-questions.mjs đã quyết.
export type QuestionRow = [vi: string, en: string, level: LevelKey, access: "f" | "p", tier?: "x"];
export type JdQuestionMap = { q: Record<string, QuestionRow>; skill: Record<string, string[]>; senior: Record<string, string[]>; product: Record<string, string[]> };

// Thứ tự trong mảng là thứ tự ưu tiên khi còn ít ngày (JD nhắc nhiều lên trước).
// product: tag của sản phẩm JD gọi đích danh (faces ở skills.ts).
export type Wanted = { id: string; strength: Strength; product?: string };
export type PlanQuestion = { key: string; topic: string; slug: string; title: string; level: LevelKey; isFree: boolean; skill: string };
export type SkillLoad = { id: string; strength: Strength; count: number };
export type ScheduleDay = { day: number; date: string; questions: PlanQuestion[]; skills: string[] };
export type Schedule = { days: ScheduleDay[]; questions: PlanQuestion[]; loads: SkillLoad[]; total: number; free: number; perDay: number };

export const MAX_QUESTIONS = 180;
export const DEFAULT_DAYS = 7;

const LEVEL_TURNS: Record<TargetLevel, LevelKey[]> = { junior: ["j", "j", "m"], middle: ["m", "j", "m", "s"], senior: ["s", "m", "s"] };
// Hết câu của cấp đang cần thì lấy cấp gần nhất.
const NEAREST: Record<LevelKey, LevelKey[]> = { j: ["j", "m", "s"], m: ["m", "j", "s"], s: ["s", "m", "j"] };
// Câu giới thiệu dự án luôn đứng đầu phần này, cấp nào cũng vậy.
const SOFT_TURNS: LevelKey[] = ["j", "m", "s"];
const LEVEL_RANK: Record<LevelKey, number> = { j: 0, m: 1, s: 2 };

export function questionsPerDay(days: number): number {
  return days <= 2 ? 12 : days <= 5 ? 8 : 6;
}

function softQuestions(days: number): number {
  return days <= 2 ? 1 : days <= 5 ? 2 : 3;
}

// JD nhắc nhiều lần thì quan trọng hơn; bằng nhau thì nền trước.
export function wantedFrom(skills: readonly FoundSkill[]): Wanted[] {
  return [...skills].sort((a, b) => Number(a.strength === "plus") - Number(b.strength === "plus") || b.count - a.count || skillRank(a.id) - skillRank(b.id)).map(({ id, strength, faces }) => ({ id, strength, product: productNamed(id, faces) }));
}

export function buildSchedule(map: JdQuestionMap, wanted: readonly Wanted[], { level, days, today, locale }: { level: TargetLevel; days: number; today: string; locale: Locale }): Schedule {
  const used = new Set<string>();
  const picked = new Map<string, string[]>();
  const unnamed = new Set(Object.entries(map.product).flatMap(([product, keys]) => (wanted.some((skill) => skill.product === product) ? [] : keys)));

  const poolOf = (skill: string) => [...(map.skill[skill] ?? []), ...(level === "senior" ? (map.senior[skill] ?? []) : [])];

  function take(skill: string, turns: LevelKey[], product?: string): boolean {
    const own = picked.get(skill) ?? [];
    const pool = poolOf(skill).filter((key) => !used.has(key) && !unnamed.has(key));
    const named = product && own.length % 2 === 1 ? pool.filter((key) => map.product[product]?.includes(key)) : [];
    for (const keys of [named, pool]) {
      for (const wantedLevel of NEAREST[turns[own.length % turns.length]]) {
        const everyTier = keys.filter((key) => map.q[key][2] === wantedLevel);
        const core = everyTier.filter((key) => map.q[key][4] !== "x");
        const atLevel = core.length > 0 ? core : everyTier;
        const key = atLevel.find((candidate) => map.q[candidate][3] === "f") ?? atLevel[0];
        if (key) {
          used.add(key);
          picked.set(skill, [...own, key]);
          return true;
        }
      }
    }
    return false;
  }

  const known = wanted.filter((skill) => skill.id !== SOFT_SKILLS && map.skill[skill.id]?.length);
  const musts = known.filter((skill) => skill.strength === "must");
  const pluses = known.filter((skill) => skill.strength === "plus");
  const budget = Math.min(MAX_QUESTIONS, days * questionsPerDay(days));
  if (known.length > 0) for (let index = 0; index < softQuestions(days); index++) take(SOFT_SKILLS, SOFT_TURNS);

  let left = budget - (picked.get(SOFT_SKILLS)?.length ?? 0);
  for (let round = 1, idle = 0; left > 0 && idle < 2; round++) {
    let isTaken = false;
    for (const skill of round % 2 === 1 ? musts : [...musts, ...pluses]) {
      if (left === 0) break;
      if (!take(skill.id, LEVEL_TURNS[level], skill.product)) continue;
      left--;
      isTaken = true;
    }
    idle = isTaken ? 0 : idle + 1;
  }

  const order = [...known].sort((a, b) => Number(a.strength === "plus") - Number(b.strength === "plus") || skillRank(a.id) - skillRank(b.id));
  const questions = [...order.map((skill) => skill.id), SOFT_SKILLS].flatMap((skill) => {
    const tierRank = (key: string) => (map.q[key][4] === "x" ? 1 : 0);
    const position = new Map(poolOf(skill).map((key, index) => [key, index]));
    return (picked.get(skill) ?? [])
      .sort((a, b) => LEVEL_RANK[map.q[a][2]] - LEVEL_RANK[map.q[b][2]] || tierRank(a) - tierRank(b) || (position.get(a) ?? 0) - (position.get(b) ?? 0))
      .map((key): PlanQuestion => {
        const [vi, en, questionLevel, access] = map.q[key];
        const slash = key.indexOf("/");
        return { key, topic: key.slice(0, slash), slug: key.slice(slash + 1), title: locale === "vi" ? vi : en, level: questionLevel, isFree: access === "f", skill };
      });
  });

  const perDay = Math.ceil(questions.length / days);
  return {
    days: Array.from({ length: days }, (_, index) => {
      const own = questions.slice(index * perDay, (index + 1) * perDay);
      return { day: index + 1, date: addDays(today, index), questions: own, skills: [...new Set(own.map((question) => question.skill))] };
    }),
    questions,
    loads: order.map((skill) => ({ ...skill, count: picked.get(skill.id)?.length ?? 0 })),
    total: questions.length,
    free: questions.filter((question) => question.isFree).length,
    perDay,
  };
}

// Tổng câu của mỗi kỹ năng trong ngân hàng, cho lưới "bấm công nghệ bạn thấy" lúc chưa có JD (tính lúc dựng trang).
export function skillCounts(map: JdQuestionMap): Record<string, number> {
  return Object.fromEntries(SKILLS.map((skill) => [skill.id, map.skill[skill.id]?.length ?? 0]));
}

// Bản đồ câu hỏi nặng gần 70 KB nén: chỉ tải khi người xem bắt đầu dán JD hay chọn kỹ năng.
export async function loadJdQuestions(): Promise<JdQuestionMap> {
  const { default: map } = await import("./questions.generated.json");
  return map as unknown as JdQuestionMap;
}
