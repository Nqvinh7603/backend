"use client";

import { Check, ChevronDown, Copy, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
import { TweenNumber } from "@/components/ui/tween-number";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { QuizText } from "@/features/interview/quiz-text";
import { ReviewedOptions } from "@/features/interview/reviewed-options";
import { threadsShareUrl } from "@/features/referral/share";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { duelErrorText } from "./duel-lobby";
import { duelLobbyPath, duelRoomPath, duelShareUrl, me, myPick, opponent, outcome, playerName, remainingMs, type DuelPlayer, type DuelResult, type DuelRound, type DuelState, type DuelView, type QuestionText, type RoomTexts } from "./model";
import { duelStrings, type DuelStrings } from "./strings";
import { useDuelSocket } from "./use-duel-socket";

type Load = { kind: "loading" } | { kind: "room"; room: DuelView } | { kind: "result"; result: DuelResult } | { kind: "missing"; message: string };

// Trang phòng Đấu nhanh (/dau/<code>/, /en/duel/<code>/). Tải phòng qua REST; người chơi thì nối WebSocket và mọi thứ
// sau đó đến từ máy chủ. Khách thấy ai thách và nút đăng nhập quay lại đúng phòng; thành viên chưa có ghế thì "Nhận lời".
// Phòng đã hết hạn mà trận đã xong: hiện kết quả đã lưu.
export function DuelRoom({ locale, code }: { locale: Locale; code: string }) {
  const t = duelStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    let cancelled = false;
    void loadRoom(code, t).then((value) => {
      if (!cancelled) setLoad(value);
    });
    return () => {
      cancelled = true;
    };
  }, [isLoading, code, t, user?.id]);

  const seated = load.kind === "room" && load.room.you !== null;
  const { state, answer } = useDuelSocket(code, seated, load.kind === "room" ? load.room : null);

  async function join() {
    setJoining(true);
    setJoinError(null);
    try {
      setLoad({ kind: "room", room: await api<DuelView>(`/duels/${code}/join`, { method: "POST" }) });
    } catch (cause) {
      setJoinError(duelErrorText(t, cause));
    } finally {
      setJoining(false);
    }
  }

  if (isLoading || load.kind === "loading") return <p className="mt-8 text-ui text-muted-foreground">{t.loading}</p>;
  if (load.kind === "missing") return <Missing locale={locale} t={t} message={load.message} />;
  if (load.kind === "result") return <StoredResult locale={locale} t={t} result={load.result} />;

  const room = state.room ?? load.room;
  if (room.you === null) {
    const host = room.players.find((player) => player.seat === 0);
    const hostName = playerName(host, t.opponentFallback);
    const canJoin = room.phase === "WAITING" && room.players.length < 2 && !room.reserved;
    return (
      <section className="mt-8 grid gap-4 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <p className="text-subhead text-balance text-foreground">{t.guestInvite(hostName)}</p>
        {!user ? (
          <Button asChild size="lg" className="w-full sm:w-fit">
            <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(duelRoomPath(locale, code))}`}>{t.guestSignIn}</Link>
          </Button>
        ) : canJoin ? (
          <Button size="lg" className="w-full sm:w-fit" onClick={join} disabled={joining}>
            {t.accept}
          </Button>
        ) : (
          <p className="text-ui text-muted-foreground">{room.phase === "WAITING" ? t.full : t.errors.room_closed}</p>
        )}
        {joinError && (
          <p role="alert" className="text-ui text-destructive">
            {joinError}
          </p>
        )}
      </section>
    );
  }
  return <Game locale={locale} t={t} state={{ ...state, room }} onAnswer={answer} />;
}

// Phòng còn sống; không thì kết quả đã lưu (trận xong, phòng đã hết hạn); không thì "không tìm thấy".
async function loadRoom(code: string, t: DuelStrings): Promise<Load> {
  try {
    return { kind: "room", room: await api<DuelView>(`/duels/${code}`) };
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 404) {
      try {
        return { kind: "result", result: await api<DuelResult>(`/duels/${code}/result`) };
      } catch {
        return { kind: "missing", message: t.notFound };
      }
    }
    return { kind: "missing", message: duelErrorText(t, cause) };
  }
}

function Missing({ locale, t, message }: { locale: Locale; t: DuelStrings; message: string }) {
  return (
    <section className="mt-8 grid gap-4 rounded-2xl border border-border bg-card p-5">
      <p className="text-ui text-foreground">{message}</p>
      <Button asChild className="w-full sm:w-fit">
        <Link href={duelLobbyPath(locale)}>{t.newRoom}</Link>
      </Button>
    </section>
  );
}

// --- trận đấu -------------------------------------------------------------------------------------------

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

// Chữ câu hỏi: tải lại khi sang câu mới hoặc khi một câu lộ đáp án (route chỉ trả lời giải thích của câu đã lộ).
function useTexts(locale: Locale, room: DuelView) {
  const [texts, setTexts] = useState<RoomTexts>({ current: null, revealed: [] });
  const key = `${room.code}:${room.phase === "QUESTION" ? room.index : -1}:${room.rounds.length}`;
  const code = room.code;
  const shouldLoad = room.phase === "QUESTION" || room.rounds.length > 0;
  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    fetch(localePath(locale, `/duel/q/${code}/`), { headers: { Accept: "application/json" }, cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<RoomTexts>) : null))
      .then((value) => {
        if (value && !cancelled) setTexts(value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key, locale, code, shouldLoad]); // key: câu mới hoặc thêm một câu lộ đáp án
  return texts;
}

function Game({ locale, t, state, onAnswer }: { locale: Locale; t: DuelStrings; state: DuelState & { room: DuelView }; onAnswer: (q: number, shown: number) => void }) {
  const room = state.room;
  const live = room.phase === "COUNTDOWN" || room.phase === "QUESTION" || room.phase === "REVEAL" || room.phase === "WAITING";
  const now = useNow(live);
  const texts = useTexts(locale, room);
  const left = remainingMs(state, now);
  const mine = me(room);
  const theirs = opponent(room);

  return (
    <div className="mt-6 grid gap-5">
      {state.connection === "reconnecting" && (
        <p role="status" className="border border-warning/40 bg-warning-bg px-3 py-2 text-ui text-foreground">
          {t.reconnecting}
        </p>
      )}
      {state.error && t.errors[state.error] && (
        <p role="alert" className="text-ui text-destructive">
          {t.errors[state.error]}
        </p>
      )}
      {room.players.length === 2 && <Scoreboard t={t} room={room} mine={mine} theirs={theirs} />}
      {room.phase === "WAITING" && <Waiting locale={locale} t={t} room={room} left={left} />}
      {room.phase === "COUNTDOWN" && (
        <section className="grid place-items-center gap-3 overflow-clip rounded-2xl border border-border bg-card p-10 text-center">
          <p className="text-ui text-muted-foreground">{t.ready}</p>
          <p className="text-display font-bold tabular-nums text-primary" aria-live="assertive">
            {Math.max(1, Math.ceil(left / 1000))}
          </p>
        </section>
      )}
      {(room.phase === "QUESTION" || room.phase === "REVEAL") && <QuestionCard t={t} state={state} texts={texts} left={left} onAnswer={onAnswer} />}
      {(room.phase === "FINISHED" || room.phase === "CANCELLED") && <LiveResult locale={locale} t={t} room={room} texts={texts} />}
    </div>
  );
}

function Scoreboard({ t, room, mine, theirs }: { t: DuelStrings; room: DuelView; mine?: DuelPlayer; theirs?: DuelPlayer }) {
  const status = (player?: DuelPlayer) => {
    if (!player) return "";
    if (!player.connected) return t.offline;
    if (room.phase !== "QUESTION") return "";
    return player.answered ? t.opponentAnswered : t.thinking;
  };
  return (
    <div className="grid grid-cols-2 overflow-clip rounded-2xl border border-border bg-card">
      {[mine, theirs].map((player, i) => {
        // Hết trận: bên thắng sáng lên (nền nhấn nhạt, số màu nhấn), chuyển màu 320 ms.
        const isWinner = room.phase === "FINISHED" && room.winner !== null && room.you !== null && (i === 0 ? room.winner === room.you : room.winner !== room.you);
        return (
        <div key={i} className={cn("grid gap-0.5 p-3 transition-colors duration-320 sm:p-4", i === 1 && "border-l border-border text-right", isWinner && "bg-primary-light")}>
          <span className="truncate text-meta text-muted-foreground">{i === 0 ? t.you : playerName(player, t.opponentFallback)}</span>
          <span className={cn("text-subhead font-bold tabular-nums transition-colors duration-320", isWinner ? "text-primary" : "text-foreground")}>{player?.score ?? 0}</span>
          <span className={cn("min-h-5 text-meta", player && !player.connected ? "text-destructive" : player?.answered ? "text-success" : "text-muted-foreground")}>{status(player)}</span>
        </div>
        );
      })}
    </div>
  );
}

function Waiting({ locale, t, room, left }: { locale: Locale; t: DuelStrings; room: DuelView; left: number }) {
  const link = duelShareUrl(locale, room.code);
  const [copied, setCopied] = useState(false);
  if (room.players.length === 2) {
    return <p className="rounded-2xl border border-border bg-card p-5 text-ui text-foreground">{t.ready}</p>;
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // trình duyệt chặn clipboard: người dùng tự chép từ ô
    }
  }
  return (
    <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-subhead text-foreground">{t.waitingFriend}</h2>
      <p className="text-ui text-muted-foreground">{t.shareInvite}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} className="h-10 min-w-0 flex-1 border border-input bg-background px-3 text-ui text-foreground" aria-label={t.shareInvite} />
        <Button variant="outline" onClick={copy} className="h-10">
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? t.copied : t.copy}
        </Button>
      </div>
      <Button asChild className="w-full sm:w-fit">
        <a href={threadsShareUrl(link, t.inviteText)} target="_blank" rel="noopener noreferrer">
          {t.shareThreads}
        </a>
      </Button>
      <p className="text-meta text-muted-foreground">{t.expiresIn(Math.max(1, Math.ceil(left / 60_000)))}</p>
    </section>
  );
}

function QuestionCard({ t, state, texts, left, onAnswer }: { t: DuelStrings; state: DuelState & { room: DuelView }; texts: RoomTexts; left: number; onAnswer: (q: number, shown: number) => void }) {
  const room = state.room;
  const index = room.index;
  const revealedRound = room.phase === "REVEAL" ? room.rounds.find((round) => round.index === index) : undefined;
  const text: QuestionText | null = revealedRound ? (texts.revealed.find((item) => item.index === index) ?? null) : texts.current?.index === index ? texts.current : (texts.revealed.find((item) => item.index === index) ?? null);
  const pick = revealedRound ? (revealedRound.picks.find((p) => p.seat === room.you)?.shown ?? null) : myPick(state);
  const theirPick = revealedRound?.picks.find((p) => p.seat !== room.you)?.shown ?? null;
  const totalMs = room.phase === "QUESTION" ? 15_000 : 1;
  const seconds = Math.ceil(left / 1000);
  return (
    <section className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-live="polite">
      <div className="flex items-center justify-between text-meta text-muted-foreground">
        <span>{t.questionOf(index + 1, room.total)}</span>
        {room.phase === "QUESTION" && <span className={cn("tabular-nums font-semibold", seconds <= 5 ? "text-destructive" : "text-foreground")}>{t.seconds(seconds)}</span>}
      </div>
      {room.phase === "QUESTION" && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-1 bg-primary transition-[width] duration-200 ease-linear motion-reduce:transition-none" style={{ width: `${Math.min(100, (100 * left) / totalMs)}%` }} />
        </div>
      )}
      {text ? (
        <>
          <p className="text-meta text-muted-foreground">{text.title}</p>
          <h2 className="text-subhead text-pretty wrap-anywhere text-foreground">
            <QuizText text={text.question} />
          </h2>
          <div className="grid gap-2">
            {text.options.map((option, shown) => {
              const isRight = revealedRound?.correct === shown;
              const isMine = pick === shown;
              const isTheirs = theirPick === shown;
              return (
                <button
                  key={shown}
                  type="button"
                  disabled={room.phase !== "QUESTION" || pick !== null}
                  onClick={() => onAnswer(index, shown)}
                  className={cn(
                    "flex min-h-12 items-start gap-3 border px-3 py-3 text-left text-ui text-foreground disabled:cursor-default",
                    !revealedRound && isMine && "border-primary bg-primary/5",
                    !revealedRound && !isMine && "border-border hover:border-primary/60",
                    revealedRound && isRight && "border-success bg-success-bg",
                    revealedRound && !isRight && isMine && "border-destructive bg-destructive/5",
                    revealedRound && !isRight && !isMine && "border-border opacity-70",
                  )}
                >
                  <span className="mt-0.5 w-5 shrink-0 font-semibold text-muted-foreground">{String.fromCharCode(65 + shown)}</span>
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <QuizText text={option} />
                    {revealedRound && isMine && !isRight && text.reasons?.[shown] && (
                      <span className="mt-1 block text-desc text-muted-foreground" data-option-reason>
                        <QuizText text={text.reasons[shown]} />
                      </span>
                    )}
                  </span>
                  {revealedRound && (isMine || isTheirs) && (
                    <span className="shrink-0 text-meta text-muted-foreground">{[isMine ? t.you : null, isTheirs ? t.opponentFallback : null].filter(Boolean).join(", ")}</span>
                  )}
                </button>
              );
            })}
          </div>
          {room.phase === "QUESTION" && pick !== null && <p className="text-ui text-muted-foreground">{t.waitingOpponent}</p>}
          {state.rejected?.q === index && t.rejected[state.rejected.result] && <p className="text-ui text-destructive">{t.rejected[state.rejected.result]}</p>}
          {revealedRound && (
            <p className="flex items-start gap-2 text-ui text-foreground">
              {pick === revealedRound.correct ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />}
              <span>
                <strong>{pick === null ? t.timeout : pick === revealedRound.correct ? t.right : t.wrong}.</strong> <QuizText text={text.why ?? ""} />
              </span>
            </p>
          )}
        </>
      ) : (
        <p className="text-ui text-muted-foreground">{t.loading}</p>
      )}
    </section>
  );
}

// --- kết quả --------------------------------------------------------------------------------------------

function headline(t: DuelStrings, room: DuelView): string {
  if (room.phase === "CANCELLED") return room.reason === "EXPIRED" ? t.expired : room.reason === "ABANDONED" ? t.abandoned : t.cancelled;
  const result = outcome(room);
  if (room.reason === "FORFEIT") return result === "win" ? t.forfeitWin : t.forfeitLoss;
  return result === "win" ? t.win : result === "loss" ? t.loss : t.draw;
}

function LiveResult({ locale, t, room, texts }: { locale: Locale; t: DuelStrings; room: DuelView; texts: RoomTexts }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = me(room);
  const theirs = opponent(room);
  const finished = room.phase === "FINISHED";
  const offer = room.nextCode && room.rematchSeat !== null && room.rematchSeat !== room.you;

  async function rematch() {
    if (room.nextCode && offer) {
      try {
        await api<DuelView>(`/duels/${room.nextCode}/join`, { method: "POST" });
      } catch {
        // đã có ghế hoặc phòng đầy: trang phòng sẽ báo
      }
      router.push(duelRoomPath(locale, room.nextCode));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await api<{ code: string }>(`/duels/${room.code}/rematch`, { method: "POST" });
      router.push(duelRoomPath(locale, next.code));
    } catch (cause) {
      setError(duelErrorText(t, cause));
      setBusy(false);
    }
  }

  const shareLink = duelShareUrl(locale, room.code);
  return (
    // Thẻ kết quả trượt lên; thắng thì thêm giấy hoa một giây, một lần (Confetti chỉ gắn khi thắng).
    <section className="slide-up relative grid gap-5 overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-6">
      {finished && outcome(room) === "win" && <Confetti />}
      <h2 className={cn("text-title font-bold text-balance", outcome(room) === "win" ? "text-primary" : "text-foreground")}>{headline(t, room)}</h2>
      {finished && (
        <p className="text-lead tabular-nums text-foreground">
          <TweenNumber value={mine?.score ?? 0} delay={200} /> - <TweenNumber value={theirs?.score ?? 0} delay={200} />
          <span className="ml-2 text-ui text-muted-foreground">({t.correctCount(mine?.correct ?? 0, room.total)})</span>
        </p>
      )}
      {offer && <p className="text-ui text-foreground">{t.rematchOffer(playerName(theirs, t.opponentFallback))}</p>}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {finished && (
          <Button size="lg" onClick={rematch} disabled={busy}>
            {offer ? t.rematchJoin : t.rematch}
          </Button>
        )}
        {finished && (
          <Button asChild size="lg" variant="outline">
            <a href={threadsShareUrl(shareLink, t.shareText(mine?.score ?? 0, theirs?.score ?? 0))} target="_blank" rel="noopener noreferrer">
              {t.share}
            </a>
          </Button>
        )}
        <Button asChild size="lg" variant="ghost">
          <Link href={duelLobbyPath(locale)}>{t.backToLobby}</Link>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-ui text-destructive">
          {error}
        </p>
      )}
      {room.rounds.length > 0 && (
        <div className="grid gap-2">
          <h3 className="text-ui font-semibold text-foreground">{t.breakdown}</h3>
          <ol className="grid gap-1">
            {room.rounds.map((round) => (
              <RoundReview key={round.index} locale={locale} t={t} round={round} you={room.you} text={texts.revealed.find((item) => item.index === round.index)} />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

// Một câu của trận đã xong: điểm hai bên, mở ra là đề và bốn lựa chọn kèm vì sao đúng / sai. Câu mình trả lời sai mở sẵn.
function RoundReview({ locale, t, round, you, text }: { locale: Locale; t: DuelStrings; round: DuelRound; you: number | null; text: QuestionText | undefined }) {
  const my = round.picks.find((pick) => pick.seat === you);
  const their = round.picks.find((pick) => pick.seat !== you);
  const row = (
    <>
      <span className="tabular-nums text-muted-foreground">{round.index + 1}</span>
      <span className="line-clamp-2 min-w-0 text-foreground sm:line-clamp-1">{text?.title ?? round.slug}</span>
      <Mark correct={my?.correct ?? false} points={my?.points ?? 0} t={t} />
      <Mark correct={their?.correct ?? false} points={their?.points ?? 0} t={t} />
    </>
  );
  if (!text?.reasons) return <li className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto_auto_1rem] items-center gap-2 border-t border-border py-2.5 text-ui">{row}</li>;
  return (
    <li className="border-t border-border">
      <details className="group" open={!my?.correct}>
        <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[1.5rem_minmax(0,1fr)_auto_auto_1rem] items-center gap-2 py-2.5 text-ui hover:bg-item-hover [&::-webkit-details-marker]:hidden">
          {row}
          <ChevronDown className="size-4 text-muted-foreground transition-transform duration-120 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="pt-1 pb-5 text-left">
          <p className="text-body font-semibold text-pretty wrap-anywhere text-foreground">
            <QuizText text={text.question} />
          </p>
          {(my?.shown ?? null) === null && <p className="mt-2 text-meta text-muted-foreground">{t.timeout}</p>}
          <ReviewedOptions
            labels={{ right: t.rightPick, picked: t.yourPick }}
            options={text.options.map((option, shown) => ({ text: option, reason: text.reasons?.[shown], isRight: shown === round.correct, isPicked: shown === my?.shown }))}
          />
          <Link href={localePath(locale, `/interview/${round.topic}/${round.slug}/`)} prefetch={false} className="mt-3 inline-block text-ui font-semibold text-primary hover:underline">
            {t.readCard}
          </Link>
        </div>
      </details>
    </li>
  );
}

function Mark({ correct, points, t }: { correct: boolean; points: number; t: DuelStrings }) {
  return (
    <span className={cn("inline-flex w-12 items-center justify-end gap-1 tabular-nums sm:w-16", correct ? "text-success" : "text-muted-foreground")}>
      {correct ? <Check className="size-3.5" aria-label={t.right} /> : <X className="size-3.5" aria-label={t.wrong} />}
      {points}
    </span>
  );
}

function StoredResult({ locale, t, result }: { locale: Locale; t: DuelStrings; result: DuelResult }) {
  const [host, guest] = [0, 1].map((seat) => result.players.find((player) => player.seat === seat));
  const names = [playerName(host, t.opponentFallback), playerName(guest, t.opponentFallback)];
  const line = result.winnerSeat === null ? t.draw : t.winnerLine(names[result.winnerSeat]);
  return (
    <section className="slide-up mt-8 grid gap-4 rounded-2xl border border-border bg-card p-5 text-center sm:p-8">
      <p className="text-display font-bold tabular-nums text-primary">
        {host?.score ?? 0} - {guest?.score ?? 0}
      </p>
      <div>
        <p className="text-subhead wrap-anywhere text-foreground">
          {names[0]} vs {names[1]}
        </p>
        <p className="mt-1 text-ui text-muted-foreground">{line}</p>
      </div>
      <Button asChild size="lg" className="mx-auto w-full sm:w-fit">
        <Link href={duelLobbyPath(locale)}>{t.newRoom}</Link>
      </Button>
    </section>
  );
}
