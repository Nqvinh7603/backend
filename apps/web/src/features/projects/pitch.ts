import { shortName, type DossierData, type StoryKey } from "./document";
import { TECHS } from "./techs";

// Bản nói 60–90 giây (tab Kể dự án): không lưu, ghép lại từ sáu ô mỗi lần vẽ. Mỗi ô thành một đoạn có nhãn nhỏ
// (nhãn chỉ để nhìn, không đọc, không tính chữ). Thời lượng ước theo 150 chữ mỗi phút, nhịp nói thường khi phỏng vấn.
// Chữ nối viết tiếng Việt (bản nói chỉ có tiếng Việt, chủ dự án chốt 07/12/2026).

export const WORDS_PER_MINUTE = 150;
export const TARGET_SECONDS = { min: 60, max: 90 } as const;

export type PitchPart = { key: "problem" | "architecture" | "role" | "challenge" | "scale" | "hindsight"; text: string };
export type PitchCheck = { key: "numbers" | "firstPerson" | "problemFirst" | "underLimit"; ok: boolean };
export type Pitch = { parts: PitchPart[]; words: number; seconds: number; checks: PitchCheck[] };

function clean(value: string | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

// Chữ đầu viết thường khi ghép giữa câu, trừ từ viết hoa cả cụm (API, AWS, JWT) hay tên riêng có chữ hoa giữa từ.
function lowerFirst(text: string) {
  const first = text.split(" ")[0] ?? "";
  if (first.length > 1 && first === first.toUpperCase()) return text;
  if (first.slice(1) !== first.slice(1).toLocaleLowerCase("vi") || mentionsTech(first)) return text;
  return text.charAt(0).toLocaleLowerCase("vi") + text.slice(1);
}

function sentence(text: string) {
  const value = clean(text);
  if (!value) return "";
  return /[.!?…]$/.test(value) ? value : `${value}.`;
}

function joinSentences(values: string[]) {
  return values.map(sentence).filter(Boolean).join(" ");
}

export function countWords(text: string) {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

export function secondsFor(words: number) {
  return Math.round((words / WORDS_PER_MINUTE) * 60);
}

export function assemblePitch(data: DossierData, title: string): Pitch {
  const s = (key: StoryKey) => clean(data.story[key]);
  const parts: PitchPart[] = [];
  const name = shortName(title);

  const problem = s("problem");
  if (problem) parts.push({ key: "problem", text: sentence(name && !problem.toLowerCase().startsWith(name.toLowerCase()) ? `${name} là ${lowerFirst(problem)}` : problem) });

  const architecture = s("architecture");
  if (architecture) parts.push({ key: "architecture", text: sentence(`Kiến trúc là ${lowerFirst(architecture)}`) });

  const role = [s("mine") && `Em tự làm ${lowerFirst(s("mine"))}`, s("team") && `Người khác trong team làm ${lowerFirst(s("team"))}`, s("ai") && `Phần AI viết: ${lowerFirst(s("ai"))}`].filter(Boolean) as string[];
  if (role.length) parts.push({ key: "role", text: joinSentences(role) });

  const star = [s("situation") && `Khó nhất là ${lowerFirst(s("situation"))}`, s("task"), s("action"), s("result")].filter(Boolean) as string[];
  if (star.length) parts.push({ key: "challenge", text: joinSentences(star) });

  const scaleLabels: [StoryKey, string][] = [["users", "người dùng"], ["rps", "RPS cao điểm"], ["p99", "p99"], ["data", "dữ liệu"]];
  const numbers = scaleLabels.filter(([key]) => s(key)).map(([key, label]) => `${label} ${lowerFirst(s(key))}`);
  const measure = s("measure");
  const scale = [numbers.join(", "), measure && `đo bằng ${lowerFirst(measure)}`].filter(Boolean).join("; ");
  if (scale) parts.push({ key: "scale", text: sentence(scale.charAt(0).toLocaleUpperCase("vi") + scale.slice(1)) });

  const hindsight = s("hindsight");
  if (hindsight) parts.push({ key: "hindsight", text: sentence(`Nếu làm lại, ${lowerFirst(hindsight)}`) });

  const words = parts.reduce((sum, part) => sum + countWords(part.text), 0);
  const seconds = secondsFor(words);
  return { parts, words, seconds, checks: checksFor(data, seconds) };
}

// Bốn phép kiểm của bản nói:
//   numbers       có ít nhất một con số ở quy mô hoặc kết quả STAR (người hỏi nhớ số, không nhớ tính từ)
//   firstPerson   không "bọn em", "chúng em", "chúng tôi", "team em": nói phần của mình
//   problemFirst  ô Bài toán có chữ và không nhắc tên công nghệ nào
//   underLimit    bản nói không quá 90 giây
const WE = /(^|[^\p{L}])(bọn|chúng)\s+(em|tôi|mình)([^\p{L}]|$)|(^|[^\p{L}])team\s+em([^\p{L}]|$)/iu;
const TECH_WORDS = [...new Set(TECHS.flatMap((tech) => [tech.name, ...tech.name.split(/[\s/+]+/)]).filter((word) => word.length >= 3 && !["Web", "MVC", "Data", "Cache", "Bean", "Compose"].includes(word)))];
const TECH_PATTERN = new RegExp(`(^|[^\\p{L}])(${TECH_WORDS.map((word) => word.replace(/[.+*?^${}()|[\]\\]/g, "\\$&")).join("|")})([^\\p{L}]|$)`, "iu");

export function mentionsTech(text: string) {
  return TECH_PATTERN.test(text);
}

export function checksFor(data: DossierData, seconds: number): PitchCheck[] {
  const all = Object.values(data.story).join("\n");
  const numberFields: StoryKey[] = ["users", "rps", "p99", "data", "result"];
  const problem = clean(data.story.problem);
  return [
    { key: "numbers", ok: numberFields.some((key) => /\d/.test(data.story[key] ?? "")) },
    { key: "firstPerson", ok: !WE.test(all) },
    { key: "problemFirst", ok: problem.length > 0 && !mentionsTech(problem) },
    { key: "underLimit", ok: seconds > 0 && seconds <= TARGET_SECONDS.max },
  ];
}

// Chữ để chép: các đoạn nối bằng dòng trống, không nhãn.
export function pitchText(pitch: Pitch) {
  return pitch.parts.map((part) => part.text).join("\n\n");
}
