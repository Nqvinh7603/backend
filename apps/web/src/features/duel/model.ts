import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// "Đấu nhanh 1v1": kiểu dữ liệu của API (DuelView: phòng như người xem được thấy) và máy trạng thái của màn đấu.
// Máy chủ quyết mọi thứ (câu hỏi, đồng hồ, đúng / sai); trình duyệt chỉ hiện trạng thái mới nhất, đếm ngược theo giờ máy
// chủ (lệch giờ đo ở mỗi tin) và nhớ lựa chọn vừa bấm cho tới khi máy chủ xác nhận.

export type DuelPhase = "WAITING" | "COUNTDOWN" | "QUESTION" | "REVEAL" | "FINISHED" | "CANCELLED";
export type DuelPlayer = { seat: number; name: string | null; alias: string; score: number; correct: number; answered: boolean; connected: boolean };
export type DuelQuestion = { index: number; slug: string; topic: string; order: number[]; myPick: number | null };
export type DuelPick = { seat: number; shown: number | null; correct: boolean; points: number; millis: number };
export type DuelRound = { index: number; slug: string; topic: string; order: number[]; correct: number; picks: DuelPick[] };
export type DuelView = {
  code: string;
  phase: DuelPhase;
  topic: string | null;
  level: string | null;
  total: number;
  index: number;
  phaseEndsAt: number;
  serverNow: number;
  expiresAt: number;
  you: number | null;
  players: DuelPlayer[];
  question: DuelQuestion | null;
  rounds: DuelRound[];
  winner: number | null;
  reason: string | null;
  nextCode: string | null;
  rematchSeat: number | null;
  reserved: boolean;
};

// Kết quả đã lưu (GET /api/duels/<code>/result): trang kết quả khi phòng đã hết hạn và ảnh chia sẻ.
export type DuelResult = {
  code: string;
  topic: string | null;
  level: string | null;
  reason: "COMPLETED" | "FORFEIT";
  winnerSeat: number | null;
  questions: number;
  finishedAt: string;
  players: { seat: number; name: string | null; alias: string | null; score: number; correct: number }[];
  rounds: { position: number; slug: string; picks: { seat: number; correct: boolean; points: number; millis: number | null; answered: boolean }[] }[];
};

// Chữ câu hỏi (route /<lang>/duel/q/<code>/): câu đang hỏi và các câu đã lộ đáp án (kèm lời giải thích; reasons: của từng
// lựa chọn theo thứ tự đã hiện, đáp án đúng vì sao đúng, lựa chọn sai vì sao sai).
export type QuestionText = { index: number; title: string; question: string; options: string[]; why?: string; reasons?: string[] };
export type RoomTexts = { current: QuestionText | null; revealed: QuestionText[] };

export type Connection = "idle" | "connecting" | "open" | "reconnecting" | "closed";

export type DuelState = {
  connection: Connection;
  room: DuelView | null;
  // Giờ máy chủ - giờ máy này (ms), đo khi nhận tin trạng thái.
  offset: number;
  // Lựa chọn vừa bấm, chờ máy chủ xác nhận (thứ tự đang hiện, 0-3).
  pending: { q: number; shown: number } | null;
  // Câu trả lời bị từ chối gần nhất (LATE, DUPLICATE…), để báo nhẹ.
  rejected: { q: number; result: string } | null;
  error: string | null;
  gone: boolean;
};

export type ServerMessage =
  | { t: "state"; room: DuelView }
  | { t: "ack"; q: number; result: string }
  | { t: "pong"; now: number }
  | { t: "error"; code: string };

export type DuelAction =
  | { type: "connecting" }
  | { type: "open" }
  | { type: "closed"; gone: boolean }
  | { type: "message"; message: ServerMessage; receivedAt: number }
  | { type: "select"; q: number; shown: number }
  | { type: "room"; room: DuelView; receivedAt: number };

export const initialDuelState: DuelState = { connection: "idle", room: null, offset: 0, pending: null, rejected: null, error: null, gone: false };

export function duelReducer(state: DuelState, action: DuelAction): DuelState {
  switch (action.type) {
    case "connecting":
      return { ...state, connection: state.connection === "idle" ? "connecting" : "reconnecting" };
    case "open":
      return { ...state, connection: "open", error: null };
    case "closed":
      return { ...state, connection: action.gone || isOver(state.room) ? "closed" : "reconnecting", gone: state.gone || action.gone };
    case "room":
      return withRoom(state, action.room, action.receivedAt);
    case "select": {
      const room = state.room;
      if (!room || room.phase !== "QUESTION" || room.question?.index !== action.q || room.question.myPick !== null || state.pending) return state;
      return { ...state, pending: { q: action.q, shown: action.shown }, rejected: null };
    }
    case "message": {
      const message = action.message;
      if (message.t === "state") return withRoom(state, message.room, action.receivedAt);
      if (message.t === "ack") {
        if (message.result === "ACCEPTED") return state;
        // Bị từ chối: bỏ lựa chọn tạm (trừ DUPLICATE: máy chủ đã giữ câu trả lời trước đó).
        return { ...state, pending: message.result === "DUPLICATE" ? state.pending : null, rejected: { q: message.q, result: message.result } };
      }
      if (message.t === "error") return { ...state, error: message.code };
      return state;
    }
  }
}

function withRoom(state: DuelState, room: DuelView, receivedAt: number): DuelState {
  // Tin cũ đến sau (cùng câu, lùi pha) không được ghi đè; máy chủ luôn gửi trạng thái đầy đủ nên chỉ cần so thứ tự.
  if (state.room && state.room.code === room.code && progress(room) < progress(state.room)) return state;
  const pending = state.pending && room.phase === "QUESTION" && room.question?.index === state.pending.q && room.question.myPick === null ? state.pending : null;
  return { ...state, room, offset: room.serverNow - receivedAt, pending, error: null };
}

const PHASE_ORDER: Record<DuelPhase, number> = { WAITING: 0, COUNTDOWN: 1, QUESTION: 2, REVEAL: 3, FINISHED: 9, CANCELLED: 9 };

// Thứ tự tiến của một phòng: câu trước < câu sau, trong một câu thì hỏi < lộ đáp án; kết thúc là cuối cùng.
export function progress(room: DuelView): number {
  const phase = PHASE_ORDER[room.phase];
  if (phase >= 9) return 1_000_000;
  return phase < 2 ? phase : 10 + room.index * 10 + phase;
}

export function isOver(room: DuelView | null): boolean {
  return room?.phase === "FINISHED" || room?.phase === "CANCELLED";
}

// Mili giây còn lại của pha hiện tại theo giờ máy chủ (không âm).
export function remainingMs(state: DuelState, now: number): number {
  if (!state.room) return 0;
  return Math.max(0, state.room.phaseEndsAt - (now + state.offset));
}

// Lựa chọn của mình ở câu đang hỏi: máy chủ đã nhận, hoặc đang chờ xác nhận.
export function myPick(state: DuelState): number | null {
  const room = state.room;
  if (!room?.question) return null;
  if (room.question.myPick !== null) return room.question.myPick;
  return state.pending?.q === room.question.index ? state.pending.shown : null;
}

export function me(room: DuelView): DuelPlayer | undefined {
  return room.players.find((player) => player.seat === room.you);
}

export function opponent(room: DuelView): DuelPlayer | undefined {
  return room.players.find((player) => player.seat !== room.you);
}

export type Outcome = "win" | "loss" | "draw" | "none";

export function outcome(room: Pick<DuelView, "phase" | "winner" | "you">): Outcome {
  if (room.phase !== "FINISHED" || room.you === null) return "none";
  if (room.winner === null) return "draw";
  return room.winner === room.you ? "win" : "loss";
}

// Tên hiện ra: tên như ở bảng xếp hạng, không có thì bí danh "#K7Q2MX".
export function playerName(player: { name: string | null; alias: string | null } | undefined, fallback: string): string {
  if (!player) return fallback;
  return player.name ?? (player.alias ? `#${player.alias}` : fallback);
}

export const DUEL_LEVELS = ["junior", "mid", "senior"] as const;

const ROOM_SLUG: Record<Locale, string> = { vi: "/dau/", en: "/duel/" };

// Link phòng: /dau/<code>/ (vi), /en/duel/<code>/ (en).
export function duelRoomPath(locale: Locale, code: string): string {
  return localePath(locale, `${ROOM_SLUG[locale]}${code}/`);
}

export function duelLobbyPath(locale: Locale): string {
  return localePath(locale, "/interview/duel/");
}

// Link chia sẻ (mời bạn hoặc khoe kết quả): nguồn ref=duel để trang Nguồn đăng ký đếm được.
export function duelShareUrl(locale: Locale, code: string): string {
  return `${absoluteUrl(duelRoomPath(locale, code))}?ref=duel`;
}

export function isDuelCode(code: string): boolean {
  return /^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/.test(code);
}

// WebSocket cùng origin: Traefik chuyển thẳng /api/ws/ tới API (infra/deploy.sh).
export function socketUrl(location: { protocol: string; host: string }, code: string): string {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws/duel?code=${encodeURIComponent(code)}`;
}

// Chờ trước lần nối lại thứ n (0, 1, 2…): 0,5 s, 1 s, 2 s, rồi 3 s mỗi lần (trong 20 s ân hạn của máy chủ).
export function reconnectDelay(attempt: number): number {
  return Math.min(3000, 500 * 2 ** attempt);
}
