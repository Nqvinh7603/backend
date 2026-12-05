// Phần đầu bài cho người chưa được đọc đủ bài Pro (05/12/2026). Hàm thuần, cắt trên Markdown ở server: phần sau chỗ cắt
// không bao giờ được render vào trang xem trước (HTML, RSC), nên không có gì để lộ.
//   <!-- paywall -->   dòng đánh dấu viết tay: cắt đúng ở đó (mọi mức truy cập, kể cả pro_only)
//   pro_only          chỉ phần mở bài (trước tiêu đề h2/h3 đầu tiên); mở bài quá ngắn thì tới hết mục đầu tiên
//   pro, ≥ 600 chữ    ở ranh giới mục (h2/h3) gần 40% nhất trong các ranh giới ≥ 30% (không quá 60%)
//   pro, < 600 chữ    hết mục đầu tiên; mục đó quá dài (> 50%) thì như dưới
//   không có ranh giới hợp lệ: cắt ở đầu đoạn văn gần mốc (40%, bài ngắn 30%) nhất, bài dài thì không trước 30%
// Tiêu đề trong khối code (``` / ~~~) hay trong khối ::: (lab, callout) không phải ranh giới; không cắt giữa các khối đó.
// Luôn chừa lại phần sau chỗ cắt (không cắt ở cuối bài) và phần trước chỗ cắt không rỗng.
import type { Access } from "@/features/content/status";

export const PAYWALL_MARKER = /^\s*<!--\s*paywall\s*-->\s*$/i;
export const SHORT_POST_WORDS = 600;
const TARGET = 0.4;
const SHORT_TARGET = 0.3;
const MIN_SHARE = 0.3;
const MAX_SHARE = 0.6;
const MIN_INTRO_WORDS = 40;

export type OutlineItem = { depth: 2 | 3; text: string };
export type Teaser = { teaser: string; rest: string; outline: OutlineItem[]; words: number; teaserWords: number; rule: "marker" | "intro" | "section" | "first-section" | "paragraph" };

type Line = { text: string; offset: number; wordsBefore: number; isHeading: 0 | 2 | 3; isSafe: boolean; isMarker: boolean; isBlankBefore: boolean };

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

// Mỗi dòng kèm số chữ đứng trước nó, có phải tiêu đề h2/h3 không, và có nằm ngoài khối code / ::: không (cắt được trước nó).
function scan(body: string): { lines: Line[]; words: number } {
  const lines: Line[] = [];
  let offset = 0;
  let words = 0;
  let fence: string | null = null;
  let directives = 0;
  let previousBlank = true;
  for (const text of body.split("\n")) {
    const isSafe = fence === null && directives === 0;
    const heading = isSafe ? /^(#{2,3})\s+\S/.exec(text) : null;
    lines.push({ text, offset, wordsBefore: words, isHeading: heading ? (heading[1].length as 2 | 3) : 0, isSafe, isMarker: isSafe && PAYWALL_MARKER.test(text), isBlankBefore: previousBlank });
    const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(text);
    if (fence === null && fenceMatch) fence = fenceMatch[1][0];
    else if (fence !== null && fenceMatch && fenceMatch[1][0] === fence) fence = null;
    else if (fence === null && /^\s*:{3,}[\w{]/.test(text)) directives++;
    else if (fence === null && directives > 0 && /^\s*:{3,}\s*$/.test(text)) directives--;
    if (!PAYWALL_MARKER.test(text)) words += countWords(text);
    previousBlank = text.trim() === "";
    offset += text.length + 1;
  }
  return { lines, words };
}

const plainHeading = (text: string) =>
  text
    .replace(/^#{2,3}\s+/, "")
    .replace(/\s*\{#[^}]*\}\s*$/, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .trim();

function build(body: string, lines: Line[], words: number, at: number, rule: Teaser["rule"]): Teaser {
  const cut = lines[at];
  const teaser = body.slice(0, cut.offset).replace(/\s+$/, "\n");
  const restStart = cut.isMarker ? cut.offset + cut.text.length + 1 : cut.offset;
  const rest = body.slice(restStart);
  const outline = lines.slice(at).filter((line) => line.isHeading).map((line) => ({ depth: line.isHeading as 2 | 3, text: plainHeading(line.text) }));
  return { teaser, rest, outline, words, teaserWords: cut.wordsBefore, rule };
}

export function cutTeaser(body: string, access: Exclude<Access, "free">): Teaser {
  const { lines, words } = scan(body);
  const share = (line: Line) => (words ? line.wordsBefore / words : 0);
  // Chỗ cắt hợp lệ: không ở dòng đầu (phần trước không rỗng), còn chữ phía sau.
  const isCuttable = (line: Line, index: number) => index > 0 && line.isSafe && line.wordsBefore > 0 && line.wordsBefore < words;

  const marker = lines.findIndex((line, index) => line.isMarker && index > 0);
  if (marker > 0) return build(body, lines, words, marker, "marker");

  const boundaries = lines.map((line, index) => ({ line, index })).filter(({ line, index }) => line.isHeading && isCuttable(line, index));

  if (access === "pro_only") {
    const first = boundaries[0];
    if (first && first.line.wordsBefore >= MIN_INTRO_WORDS) return build(body, lines, words, first.index, "intro");
    const second = boundaries[1];
    if (second && share(second.line) <= MAX_SHARE) return build(body, lines, words, second.index, "first-section");
    if (first) return build(body, lines, words, first.index, "intro");
    return paragraphCut(body, lines, words, SHORT_TARGET);
  }

  if (words < SHORT_POST_WORDS) {
    const afterIntro = boundaries.find(({ line }) => line.wordsBefore >= MIN_INTRO_WORDS || share(line) >= SHORT_TARGET);
    if (afterIntro && share(afterIntro.line) <= 0.5) return build(body, lines, words, afterIntro.index, "first-section");
    return paragraphCut(body, lines, words, SHORT_TARGET);
  }

  const candidates = boundaries.filter(({ line }) => share(line) >= MIN_SHARE && share(line) <= MAX_SHARE);
  if (candidates.length) {
    const best = candidates.reduce((a, b) => (Math.abs(share(b.line) - TARGET) < Math.abs(share(a.line) - TARGET) ? b : a));
    return build(body, lines, words, best.index, "section");
  }
  return paragraphCut(body, lines, words, TARGET, MIN_SHARE);
}

// Không có tiêu đề hợp lệ: đầu một đoạn văn (dòng sau dòng trống, ngoài khối) gần mốc nhất.
function paragraphCut(body: string, lines: Line[], words: number, target: number, min = 0): Teaser {
  const all = lines.map((line, index) => ({ line, index })).filter(({ line, index }) => index > 0 && line.isSafe && line.isBlankBefore && line.text.trim() !== "" && line.wordsBefore > 0 && line.wordsBefore < words);
  const atLeast = all.filter(({ line }) => line.wordsBefore / words >= min);
  const starts = atLeast.length ? atLeast : all;
  if (!starts.length) {
    // Một khối liền (hiếm): giữ tiêu đề và mô tả của trang, không lộ thân bài.
    return { teaser: "", rest: body, outline: [], words, teaserWords: 0, rule: "paragraph" };
  }
  const best = starts.reduce((a, b) => (Math.abs(b.line.wordsBefore / words - target) < Math.abs(a.line.wordsBefore / words - target) ? b : a));
  return build(body, lines, words, best.index, "paragraph");
}

// Bỏ dòng đánh dấu khỏi bản đầy đủ (comment HTML không hiện, nhưng khỏi để lọt vào RSC thừa).
export function stripPaywallMarker(body: string) {
  return body
    .split("\n")
    .filter((line) => !PAYWALL_MARKER.test(line))
    .join("\n");
}
