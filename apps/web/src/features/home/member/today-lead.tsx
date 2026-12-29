import { Check, Flame } from "lucide-react";
import Link from "next/link";
import { DAY_MS } from "@/features/progress/leitner";
import type { Store } from "@/features/progress/schema";
import { dayLog, streak } from "@/features/progress/store";
import { localePath, type Locale } from "@/lib/i18n";
import { taskCopy, todayCardStrings } from "../today-strings";
import { DAILY_CARDS, dueTomorrow } from "../today-task";
import type { Deck } from "./deck";

type Props = { locale: Locale; store: Store; now: number; isKnown: boolean };

// Bên trái đầu trang: số lớn (câu còn phải ôn, hay số câu đã làm hôm nay), một câu nói, rồi thẻ bảy ngày qua kèm chuỗi ngày.
export function TodayLead({ locale, deck, store, now, isKnown }: Props & { deck: Deck | null }) {
  const strings = todayCardStrings(locale);
  const text = strings.deck;
  const today = dayLog(store, 0, now).cards;
  const days = isKnown ? streak(store, now) : 0;
  const isReview = deck?.state === "review";
  const isDone = deck?.state === "done";
  // Xong việc hôm nay nhờ đọc bài hay nộp bài tập thì chưa có thẻ nào để đếm.
  const isWord = isDone && today === 0;
  const big = isReview ? String(deck.count) : isWord ? text.doneWord : String(today);
  const unit = isReview ? text.dueUnit : isWord ? "" : text.todayUnit(today, DAILY_CARDS);
  const note = !deck ? "" : isReview ? taskCopy(locale, { kind: "review", count: deck.count }).note : isDone ? strings.tomorrow(dueTomorrow(store, now)) : deck.items[0]?.type === "link" ? text.todoLink : text.todo;
  return (
    <div className="mh-lead">
      <div className="mh-lead-top">
      <h1 className="mh-title">{strings.heading}</h1>
      <p className="mh-big" data-word={isWord || undefined}>
        <span key={deck ? big : "wait"} className="mh-big-number" data-wait={!deck || undefined} aria-hidden={!deck || undefined}>
          {deck ? big : "0"}
        </span>
        <span className="mh-unit">{deck ? unit : ""}</span>
      </p>
      <p className="mh-note">
        {isDone && <Check className="size-5 shrink-0" aria-hidden="true" />}
        <span>{isDone && !isWord ? `${strings.done}. ${note}` : note}</span>
      </p>
      </div>
      <div className="mh-week-row">
        <div className="mh-week-head">
          <span aria-hidden="true">{text.week}</span>
          {days > 0 && (
            <Link href={localePath(locale, "/me/")} className="mh-streak">
              <Flame className="size-5" aria-hidden="true" />
              {strings.streak(days)}
            </Link>
          )}
        </div>
        <Week locale={locale} store={store} now={now} isKnown={isKnown} />
      </div>
    </div>
  );
}

// Bảy ngày gần nhất từ kho tiến độ: ô đặc có số là ngày có học (thẻ, bài đọc xong, phỏng vấn thử), ô trống là ngày nghỉ.
function Week({ locale, store, now, isKnown }: Props) {
  const text = todayCardStrings(locale).deck;
  return (
    <ol className="mh-week" aria-label={text.week}>
      {[6, 5, 4, 3, 2, 1, 0].map((offset) => {
        const log = dayLog(store, offset, now);
        const count = isKnown ? log.cards + log.topics + (log.interviews ?? 0) : 0;
        const day = isKnown ? text.days[new Date(now - offset * DAY_MS).getDay()] : "";
        return (
          <li key={offset} data-active={count > 0 || undefined} data-today={offset === 0 || undefined}>
            {isKnown && <span className="sr-only">{text.dayCount(day, count)}</span>}
            <span className="mh-day-box" aria-hidden="true">
              {count > 0 ? count : ""}
            </span>
            <span className="mh-day" aria-hidden="true">
              {day}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
