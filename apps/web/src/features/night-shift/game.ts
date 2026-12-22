import { localePath, type Locale } from "@/lib/i18n";
import { BANK, LATE_LOSS, type NightPr } from "./bank";

// Ca trực đêm Noel (24/12/2026): trò chơi cho khách, không cần đăng nhập. Mỗi ca 10 PR rút từ kho 24, tỉ lệ xấu / tốt cố định nên
// "chặn hết" chỉ được 6/10 và "merge hết" chỉ được 4/10. Mọi thứ chạy ở trình duyệt, máy chủ chỉ đếm lượt (night-events.ts).
export const ROUND_BAD = 6;
export const ROUND_GOOD = 4;
export const ROUND_TOTAL = ROUND_BAD + ROUND_GOOD;

export type Choice = "merge" | "block";
export type Rank = "off" | "awake" | "careful" | "rollback" | "favourite";
// Kết quả một ca: số PR xấu đã lỡ merge, số PR tốt chặn nhầm, tiền lỗ (triệu đồng, tiền trong game). Điểm và danh hiệu suy từ đây.
export type ShiftResult = { merged: number; blocked: number; loss: number };

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Rút một ca. `seen`: PR của ca trước, chỉ dùng lại khi hết PR mới, nên chơi lại lần hai là 10 PR khác hẳn.
export function drawRound(random: () => number, seen: readonly string[] = []): NightPr[] {
  const take = (isBad: boolean, count: number) => {
    const pool = shuffle(BANK.filter((pr) => pr.isBad === isBad), random);
    return [...pool.filter((pr) => !seen.includes(pr.id)), ...pool.filter((pr) => seen.includes(pr.id))].slice(0, count);
  };
  return shuffle([...take(true, ROUND_BAD), ...take(false, ROUND_GOOD)], random);
}

export function isRight(pr: Pick<NightPr, "isBad">, choice: Choice) {
  return choice === (pr.isBad ? "block" : "merge");
}

export function lossOf(pr: Pick<NightPr, "isBad" | "loss">, choice: Choice) {
  return isRight(pr, choice) ? 0 : pr.loss;
}

export function scoreShift(prs: readonly Pick<NightPr, "isBad" | "loss">[], choices: readonly Choice[]): ShiftResult {
  const wrong = prs.slice(0, choices.length).filter((pr, index) => !isRight(pr, choices[index]));
  return {
    merged: wrong.filter((pr) => pr.isBad).length,
    blocked: wrong.filter((pr) => !pr.isBad).length,
    loss: wrong.reduce((sum, pr) => sum + pr.loss, 0),
  };
}

export function rightAnswers({ merged, blocked }: Pick<ShiftResult, "merged" | "blocked">) {
  return ROUND_TOTAL - merged - blocked;
}

// Chặn hết (6) và merge hết (4) đều không qua nổi hạng giữa.
export function rankOf(right: number): Rank {
  if (right >= ROUND_TOTAL) return "off";
  if (right >= 8) return "awake";
  if (right >= 6) return "careful";
  if (right >= 4) return "rollback";
  return "favourite";
}

// Giờ trên màn trực: 22:00 tới 06:00, chia đều cho 10 PR.
export function shiftClock(handled: number) {
  const minutes = 22 * 60 + Math.round((8 * 60 * Math.min(handled, ROUND_TOTAL)) / ROUND_TOTAL);
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

// Tiền trong game, đơn vị vào là triệu đồng.
export function formatLoss(locale: Locale, millions: number) {
  const value = Math.round(millions);
  const number = new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 3 });
  if (value === 0) return locale === "vi" ? "0 đồng" : "0 VND";
  if (value < 1000) return locale === "vi" ? `${number.format(value)} triệu` : `${number.format(value)}M VND`;
  return locale === "vi" ? `${number.format(value / 1000)} tỷ` : `${number.format(value / 1000)}B VND`;
}

// --- link chia sẻ --------------------------------------------------------------------------------------------
// /share/night-shift/<PR xấu đã merge>-<PR tốt chặn nhầm>-<tiền lỗ>/. Máy chủ chỉ nhận số tiền mà đúng chừng ấy lỗi trong kho PR
// cộng ra được, nên link tự chế không hiện được con số vô lý. Không có dữ liệu cá nhân.
const RESULT = /^([0-6])-([0-4])-(0|[1-9]\d{0,4})$/;

// reachable[n] = mọi tổng tiền lỗ của đúng n PR xấu khác nhau.
const reachable: Set<number>[] = Array.from({ length: ROUND_BAD + 1 }, () => new Set<number>());
reachable[0].add(0);
for (const pr of BANK.filter((item) => item.isBad)) {
  for (let count = ROUND_BAD; count > 0; count--) {
    for (const sum of reachable[count - 1]) reachable[count].add(sum + pr.loss);
  }
}

export function formatShift({ merged, blocked, loss }: ShiftResult) {
  return `${merged}-${blocked}-${loss}`;
}

export function parseShift(value: string): ShiftResult | null {
  const match = RESULT.exec(value);
  if (!match) return null;
  const result = { merged: Number(match[1]), blocked: Number(match[2]), loss: Number(match[3]) };
  return reachable[result.merged].has(result.loss - result.blocked * LATE_LOSS) ? result : null;
}

export function nightShiftPath(locale: Locale) {
  return localePath(locale, "/night-shift/");
}

export function shiftResultPath(locale: Locale, result: ShiftResult) {
  return localePath(locale, `/share/night-shift/${formatShift(result)}/`);
}

export function shiftImagePath(locale: Locale, result: ShiftResult) {
  return `/card/night-shift/${locale}/${formatShift(result)}`;
}

// og:image của chính trang trò chơi (chưa có kết quả).
export const SHIFT_COVER = "cover";
export function shiftCoverPath(locale: Locale) {
  return `/card/night-shift/${locale}/${SHIFT_COVER}`;
}

// --- diff ----------------------------------------------------------------------------------------------------
export type DiffLine = { kind: "add" | "del" | "same"; text: string };

export function parseDiff(diff: string): DiffLine[] {
  return diff
    .replace(/^\n/, "")
    .split("\n")
    .map((line) => ({ kind: line[0] === "+" ? "add" : line[0] === "-" ? "del" : "same", text: line.slice(1) }));
}

export type Token = { text: string; className: string };

// Tô màu đủ dùng cho vài dòng code (class tok-* ở globals.css, .diff-code): chú thích, chuỗi, chú giải, từ khoá, số.
const KEYWORDS = "async|await|boolean|catch|const|double|for|function|if|long|new|return|throws?|try|type|var|select|from|where|update|set|and|or|not|in|is|exists|null|begin|commit|FROM|ENV|COPY|CMD";
const COMMENT: Record<NightPr["kind"], string> = { java: "\\/\\/.*", js: "\\/\\/.*", sql: "--.*", config: "#.*" };

export function tokenize(text: string, kind: NightPr["kind"]): Token[] {
  const pattern = new RegExp(`(${COMMENT[kind]})|("[^"]*"|'[^']*')|\\b(${KEYWORDS})\\b|\\b(\\d[\\d.]*)\\b`, "g");
  const out: Token[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push({ text: text.slice(last, match.index), className: "" });
    out.push({ text: match[0], className: match[1] ? "tok-comment" : match[2] ? "tok-string" : match[3] ? "tok-keyword" : "tok-number" });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), className: "" });
  return out;
}
