import type { QuestionCard, QuestionLevel } from "@/features/interview/deck";
import { isDue } from "@/features/progress/leitner";
import { questionCardId } from "@/features/progress/question-ids";
import type { Store } from "@/features/progress/schema";
import { dayLog } from "@/features/progress/store";
import { REVIEW_PER_DAY, todayView, type TodayInput, type TodayTask } from "../today-task";

// Chồng thẻ ở đầu trang chủ thành viên (22/12/2026). Phần thuần, có test. Mục lục câu là JSON công khai /search/questions/ (cùng file với
// bảng tìm): chỉ tên, đường dẫn, cấp và quyền. Đáp án tải khi lật thẻ, qua đúng cổng của trang Ôn lại.
export type IndexRow = { title: string; href: string; pro?: true; max?: true; level?: QuestionLevel };
export type Reader = { isPro: boolean; hasMax: boolean };
export type DeckItem =
  | { type: "question"; key: string; card: QuestionCard; reason: "due" | "first" | "plan" | "next"; day?: number }
  | { type: "link"; key: string; task: TodayTask };

export function toCard(row: IndexRow): QuestionCard {
  const [topic, slug] = row.href.split("/").filter(Boolean).slice(-2);
  return { id: questionCardId(slug), title: row.title, level: row.level ?? "mid", access: row.pro ? "pro" : "free", ...(row.max ? { max: true as const } : {}), topic, href: row.href };
}

export const canRead = (card: Pick<QuestionCard, "access" | "max">, reader: Reader) => card.access === "free" || (reader.isPro && (!card.max || reader.hasMax));

// Câu đến hạn mà người xem đọc được, hạn sớm trước, tối đa phần còn lại của hôm nay.
export function dueCards(cards: readonly QuestionCard[], store: Store, now: number, reader: Reader): QuestionCard[] {
  const left = Math.max(0, REVIEW_PER_DAY - dayLog(store, 0, now).cards);
  return cards
    .flatMap((card) => {
      const schedule = store.cards?.[card.id];
      return schedule && isDue(schedule, now) && canRead(card, reader) ? [{ card, due: schedule.due }] : [];
    })
    .sort((a, b) => a.due - b.due)
    .slice(0, left)
    .map(({ card }) => card);
}

const EXTRA = 2;

export type Deck = { state: "review" | "todo" | "done"; count: number; items: DeckItem[] };

// `cards` null: mục lục không tải được, khi đó việc hôm nay là một thẻ dẫn tới trang của nó.
export function buildDeck(input: TodayInput, cards: readonly QuestionCard[] | null, reader: Reader): Deck {
  const { store, now } = input;
  if (!cards) {
    const { state, task } = todayView(input);
    return { state: task.kind === "review" ? "review" : state, count: task.kind === "review" ? task.count : 0, items: [{ type: "link", key: "task", task }] };
  }
  const due = dueCards(cards, store, now, reader);
  if (due.length) return { state: "review", count: due.length, items: due.map((card) => ({ type: "question", key: card.id, card, reason: "due" })) };

  const { state, task } = todayView(input, 0);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const card = task.kind === "question" ? byId.get(questionCardId(task.href.split("/").filter(Boolean).at(-1) ?? "")) : undefined;
  const top: DeckItem =
    task.kind === "question" && card && canRead(card, reader)
      ? { type: "question", key: card.id, card, reason: task.day ? "plan" : task.isFirst ? "first" : "next", ...(task.day ? { day: task.day } : {}) }
      : { type: "link", key: "task", task };
  const extra = input.catalog.questions[input.level]
    .flatMap(({ id }) => byId.get(id) ?? [])
    .filter((item) => item.id !== card?.id && !store.cards?.[item.id] && canRead(item, reader))
    .slice(0, EXTRA)
    .map((item): DeckItem => ({ type: "question", key: item.id, card: item, reason: "next" }));
  return { state, count: 0, items: [top, ...extra] };
}

// Câu nên học tiếp của một nhóm: câu đầu tiên chưa học mà người xem đọc được.
export function nextInTopics(cards: readonly QuestionCard[], topics: readonly string[], store: Store, reader: Reader) {
  return cards.find((card) => topics.includes(card.topic) && !store.cards?.[card.id] && canRead(card, reader));
}

// "--rebase" không được gãy sau dấu gạch: chèn ký tự nối không rộng (U+2060) giữa các gạch và chữ.
export const keepFlags = (title: string) => title.replace(/(^|\s)(-{1,2})(?=\w)/g, (_, before: string, dashes: string) => before + [...dashes].map((dash) => dash + "\u2060").join(""));
