import type { TargetLevel } from "@/features/plan/plan";
import { ENGLISH_WORDS, OTHERS, SKILLS, skillRank, wordPattern, type Skill } from "./skills";

// Đọc một tin tuyển dụng ngay trong trình duyệt (23/12/2026): kỹ năng nào được nhắc, bắt buộc hay ưu tiên, cấp độ nào. Hàm thuần,
// không gọi mạng, không AI: cùng một JD luôn ra cùng một kết quả. Luật:
//   1. Cắt JD thành đoạn (dòng, gạch đầu dòng, câu) và biết đoạn đó nằm trong mục nào.
//   2. Mục Quyền lợi, Về công ty, Cách ứng tuyển… không tính ("công ty có 10 năm làm Java" không phải yêu cầu).
//   3. Mục "Ưu tiên" / "Nice to have", hoặc câu có "là lợi thế", "is a plus"… là ưu tiên; còn lại là bắt buộc.
// Chữ trùng nhau thì cụm dài thắng: "Spring Security" là bảo mật, "GitHub Actions" là CI/CD chứ không phải Git.

export type Strength = "must" | "plus";
export type Hit = { skill: string | null; start: number; end: number; strength: Strength };
export type FoundSkill = { id: string; strength: Strength; count: number; words: string[]; faces: string[] };
export type LevelSource = "title" | "years" | "text" | "default";
export type JdReading = {
  skills: FoundSkill[];
  // Công nghệ nhận ra nhưng chưa có câu hỏi.
  others: string[];
  // Chỗ tô trong JD, theo thứ tự, không đè nhau. skill null: thuộc `others`.
  hits: Hit[];
  // Phần không tính (quyền lợi, giới thiệu công ty…), để trang làm mờ.
  skipped: [start: number, end: number][];
  level: TargetLevel;
  levelFrom: LevelSource;
  years: number | null;
  needsEnglish: boolean;
};

export const MAX_JD_LENGTH = 20_000;

type Mode = Strength | "skip";
type Segment = { start: number; end: number; text: string; mode: Mode };

// Đầu mục: chữ đứng đầu đoạn (sau số thứ tự, dấu gạch, biểu tượng).
const head = (sources: string[]) => new RegExp(`^(?:${sources.join("|")})(?![\\p{L}\\p{N}])`, "iu");
const MUST_HEAD = head(["yêu cầu", "job requirements?", "requirements?", "must[\\s-]haves?", "(?:minimum |required |basic )?qualifications?", "required", "kỹ năng", "kĩ năng", "(?:technical |required |key )?skills?", "your (?:skills|profile|experience|background)", "who you are", "what (?:you(?:['’]ll| will)? need|we(?:['’]re| are) looking for|we expect|you bring)", "bạn cần", "tiêu chí", "ứng viên", "điều kiện", "trình độ", "tech(?:nology|nical)? stack", "tech(?:nologies)?", "công nghệ", "mô tả", "chi tiết công việc", "job (?:description|summary|overview|responsibilit\\w+)", "(?:key |main |your )?responsibilit\\w+", "trách nhiệm", "nhiệm vụ", "công việc", "nội dung công việc", "what you(?:['’]ll| will) (?:do|be doing)", "your (?:role|mission|job)", "(?:key )?(?:tasks|duties)", "the role", "about the (?:role|job|position)", "vị trí", "position"]);
const PLUS_HEAD = head(["ưu tiên", "điểm cộng", "lợi thế", "nice[\\s-]to[\\s-]haves?", "good[\\s-]to[\\s-]haves?", "preferred(?: qualifications?| skills?)?", "bonus(?: points?| skills?)?", "plus(?:es)?", "desirable", "desired", "kỹ năng (?:cộng thêm|ưu tiên)", "yêu cầu (?:thêm|ưu tiên)", "advantages?", "optional"]);
const SKIP_HEAD = head(["quyền lợi", "phúc lợi", "chế độ", "đãi ngộ", "benefits?", "perks?", "what we offer", "we offer", "why (?:you(?:['’]ll)?|join|us|work)", "(?:top )?\\d* ?(?:reasons|lý do)", "lý do", "(?:tại|vì) sao", "lương thưởng", "về (?:công ty|chúng tôi|chúng mình|tụi mình)", "giới thiệu (?:về )?công ty", "about (?:us|the company|our company|company)", "company (?:overview|profile|description)", "who we are", "our (?:company|culture|story)", "cách (?:thức )?ứng tuyển", "how to apply", "quy trình (?:tuyển dụng|phỏng vấn)", "(?:interview|recruitment|hiring) process", "môi trường (?:làm việc)?", "văn hoá", "văn hóa"]);
// Một dòng thông tin lẻ: bỏ đúng dòng đó, không kéo theo các dòng sau.
const FACT_LINE = head(["mức lương", "lương", "salary", "địa điểm", "location", "địa chỉ", "address", "thời gian(?: làm việc)?", "working (?:time|hours?|days?)", "hạn nộp", "deadline", "liên hệ", "contact", "email", "zalo", "số lượng", "hình thức", "phỏng vấn", "interview"]);
const PLUS_INLINE = wordPattern(["ưu tiên", "lợi thế", "điểm cộng", "nice[\\s-]to[\\s-]have", "good[\\s-]to[\\s-]have", "(?:a|an|big|huge|strong|great|definite|real)\\s(?:plus|advantage|bonus|asset)", "advantageous", "preferred", "preferably", "desirable", "không bắt buộc", "not (?:required|mandatory)", "optional(?:ly)?", "bonus"], "iu");

// Cắt thêm trong một dòng: gạch đầu dòng nằm giữa dòng (JD chép từ Facebook dồn thành một khối), hết câu, và đầu mục có dấu hai chấm.
const CUTS = /(?<=\s)[•●▪◦‣·✓✔➤►◆■*+–—-]\s+(?=\S)|(?<=[.;!?])\s+(?=[\p{L}•-])|(?<=\s)(?=(?:yêu cầu|quyền lợi|phúc lợi|ưu tiên|mô tả|trách nhiệm|nhiệm vụ|kỹ năng|requirements?|benefits?|responsibilities|nice to have|about us|về công ty)[^:\n]{0,30}:)/giu;
const LEAD_IN = /^[^\p{L}\p{N}]*(?:\d{1,2}[.)]\s*)?[^\p{L}\p{N}]*/u;
// Đầu mục dài nhất được nhận. Mục giới thiệu công ty hay viết thành câu ("Tại sao bạn sẽ yêu thích làm việc ở đây") nên cho dài hơn.
const HEADING_WORDS = { must: 6, plus: 6, skip: 12 } as const;

function compile(skill: Pick<Skill, "words" | "exact">, extra: string[] = []): RegExp[] {
  const patterns = [wordPattern([...extra, ...skill.words])];
  if (skill.exact?.length) patterns.push(wordPattern(skill.exact, "gu"));
  return patterns;
}

const SKILL_PATTERNS = SKILLS.map((skill) => ({ id: skill.id, patterns: compile(skill, skill.faces?.flatMap((face) => face.words)) }));
const OTHER_PATTERNS = OTHERS.map((other) => ({ name: other.name, patterns: compile(other) }));
const ANY_SKILL = wordPattern(SKILLS.flatMap((skill) => [...(skill.faces?.flatMap((face) => face.words) ?? []), ...skill.words]), "iu");
const ENGLISH = wordPattern(ENGLISH_WORDS, "iu");

function split(text: string): Segment[] {
  const segments: Segment[] = [];
  let mode: Mode = "must";
  let lineStart = 0;
  for (const line of text.split("\n")) {
    const cuts = [0, ...[...line.matchAll(CUTS)].map((match) => match.index), line.length];
    for (let index = 0; index + 1 < cuts.length; index++) {
      const raw = line.slice(cuts[index], cuts[index + 1]);
      if (!raw.trim()) continue;
      const body = raw.replace(LEAD_IN, "").trimEnd();
      const kind = MUST_HEAD.test(body) ? "must" : SKIP_HEAD.test(body) ? "skip" : PLUS_HEAD.test(body) ? "plus" : null;
      // Là đầu mục khi có dấu hai chấm gần đầu, hoặc cả đoạn chỉ là vài chữ và không nhắc kỹ năng nào ("Ưu tiên biết Kafka" không phải đầu mục).
      const colon = body.slice(0, 60).indexOf(":");
      const isHeading = kind !== null && (colon >= 0 || (body.split(/\s+/).length <= HEADING_WORDS[kind] && !ANY_SKILL.test(body)));
      if (isHeading) mode = kind;
      const isFact = !isHeading && FACT_LINE.test(body);
      const own: Mode = isFact ? "skip" : mode === "must" && (kind === "plus" || PLUS_INLINE.test(body)) ? "plus" : mode;
      segments.push({ start: lineStart + cuts[index], end: lineStart + cuts[index + 1], text: raw, mode: own });
    }
    lineStart += line.length + 1;
  }
  return segments;
}

type RawHit = Hit & { other: string | null; word: string };

function hitsIn(segments: Segment[], withSkipped: boolean): RawHit[] {
  const raw: RawHit[] = [];
  for (const segment of segments) {
    if (segment.mode === "skip" && !withSkipped) continue;
    const strength: Strength = segment.mode === "plus" ? "plus" : "must";
    const collect = (skill: string | null, other: string | null, patterns: RegExp[]) => {
      for (const pattern of patterns) {
        for (const match of segment.text.matchAll(pattern)) {
          const start = segment.start + match.index;
          raw.push({ skill, other, start, end: start + match[0].length, strength, word: match[0] });
        }
      }
    };
    for (const { id, patterns } of SKILL_PATTERNS) collect(id, null, patterns);
    for (const { name, patterns } of OTHER_PATTERNS) collect(null, name, patterns);
  }
  // Đè nhau: cụm bắt đầu trước, rồi cụm dài hơn.
  raw.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: RawHit[] = [];
  for (const hit of raw) {
    const last = kept.at(-1);
    if (!last || hit.start >= last.end) kept.push(hit);
    else if (hit.end - hit.start > last.end - last.start) kept[kept.length - 1] = hit;
  }
  return kept;
}

const LEVEL_WORDS: [TargetLevel, RegExp][] = [
  ["junior", wordPattern(["intern(?:ship)?", "thực tập(?: sinh)?", "fresher", "junior", "mới ra trường"], "iu")],
  ["middle", wordPattern(["middle", "mid(?:[\\s-]level)?", "intermediate", "all[\\s-]levels?", "mọi cấp(?: độ| bậc)?"], "iu")],
  ["senior", wordPattern(["senior", "sr", "lead(?:er)?", "principal", "architect", "staff", "chuyên gia", "trưởng nhóm"], "iu")],
];
// "Dưới 1,5 năm" là mức trần (thường của phần dành cho fresher), không phải số năm tin cần.
const YEAR_COUNT = String.raw`(?<![\d.,]|(?:dưới|under|below|less than)\s+)(\d{1,2}(?:[.,]\d)?)\s*(?:\+|(?:-|–|~|to|đến|tới)\s*\d{1,2}(?:[.,]\d)?)?\s*\+?\s*(?:năm|years?|yrs?|yoe)`;
const YEARS = new RegExp(YEAR_COUNT, "iu");
const EXPERIENCE = /kinh nghiệm|experience|\bexp\b|\byoe\b/iu;
// "Từ 3-5 năm Java backend", "At least 3 years in software development": không có chữ kinh nghiệm vẫn là số năm yêu cầu.
const AT_LEAST = new RegExp(`(?<![\\p{L}])(?:at least|minimum(?: of)?|min\\.?|tối thiểu|ít nhất|từ)\\s*${YEAR_COUNT}`, "iu");
const COMMITMENT = /cam kết|gắn bó|hợp đồng|contract|commit/iu;

// Tin nhận nhiều cấp ("Junior/Middle", "Middle/Senior") thì lấy Middle: bộ câu Middle có đủ cả ba cấp.
function levelIn(text: string): TargetLevel | null {
  const found = LEVEL_WORDS.filter(([, pattern]) => pattern.test(text)).map(([level]) => level);
  return found.length === 0 ? null : found.length === 1 ? found[0] : "middle";
}

function readLevel(text: string, segments: Segment[]): Pick<JdReading, "level" | "levelFrom" | "years"> {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  // "Hơn 10 năm kinh nghiệm" trong phần giới thiệu công ty không phải yêu cầu: chỉ đọc số năm ở đoạn được tính. Trang tuyển dụng hay
  // để nhãn một dòng, số năm dòng dưới ("Kinh nghiệm" / "2 năm") nên ghép hai dòng đó lại.
  const asking = segments.filter((segment) => segment.mode !== "skip").map((segment) => segment.text.trim());
  const counted = asking.join("\n");
  const asked = asking.flatMap((segment, index) => {
    const line = /^kinh nghiệm(?: làm việc)?:?$/iu.test(segment) ? `${segment} ${asking[index + 1] ?? ""}` : segment;
    const found = EXPERIENCE.test(line) ? YEARS.exec(line) : COMMITMENT.test(line) ? null : AT_LEAST.exec(line);
    return found ? [Number(found[1].replace(",", "."))] : [];
  })[0];
  const years = asked ?? null;
  const title = levelIn(lines.slice(0, 3).filter((line) => line.length <= 100).join("\n"));
  if (title) return { level: title, levelFrom: "title", years };
  if (years !== null) return { level: years <= 1 ? "junior" : years <= 4 ? "middle" : "senior", levelFrom: "years", years };
  const anywhere = levelIn(counted);
  return anywhere ? { level: anywhere, levelFrom: "text", years } : { level: "middle", levelFrom: "default", years };
}

function distinct(words: string[]): string[] {
  const seen = new Map<string, string>();
  for (const word of words) {
    const clean = word.replace(/\s+/g, " ").trim();
    if (!seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), clean);
  }
  return [...seen.values()];
}

// Tên sản phẩm được gọi đích danh trong JD, theo thứ tự ở skills.ts.
function facesIn(skill: Skill | undefined, words: string[]): string[] {
  return (skill?.faces ?? []).filter((face) => words.some((word) => wordPattern(face.words, "iu").test(word))).map((face) => face.name);
}

export function readJd(input: string): JdReading {
  const text = input.slice(0, MAX_JD_LENGTH).replace(/\r\n?/g, "\n").normalize("NFC");
  const segments = split(text);
  let hits = hitsIn(segments, false);
  // Cả tin nằm dưới "Về công ty" (không có đầu mục khác): thà đọc hết còn hơn báo không thấy gì.
  const isReadingAll = !hits.some((hit) => hit.skill);
  if (isReadingAll) hits = hitsIn(segments, true);

  const skills: FoundSkill[] = SKILLS.flatMap((skill) => {
    const own = hits.filter((hit) => hit.skill === skill.id);
    if (own.length === 0) return [];
    const words = distinct(own.map((hit) => hit.word));
    return [{ id: skill.id, strength: own.some((hit) => hit.strength === "must") ? "must" : "plus", count: own.length, words, faces: facesIn(skill, words) } satisfies FoundSkill];
  }).sort((a, b) => Number(a.strength === "plus") - Number(b.strength === "plus") || skillRank(a.id) - skillRank(b.id));

  const strengthOf = new Map(skills.map((skill) => [skill.id, skill.strength]));
  return {
    skills,
    others: distinct(hits.flatMap((hit) => (hit.other ? [hit.other] : []))),
    hits: hits.map(({ skill, start, end, strength }) => ({ skill, start, end, strength: skill ? (strengthOf.get(skill) ?? strength) : strength })),
    skipped: isReadingAll ? [] : segments.filter((segment) => segment.mode === "skip").map(({ start, end }) => [start, end]),
    ...readLevel(text, segments),
    needsEnglish: segments.some((segment) => segment.mode !== "skip" && ENGLISH.test(segment.text)),
  };
}
