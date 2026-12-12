package com.vinhnq.api.duel.domain;

import java.util.List;
import java.util.function.LongPredicate;

/**
 * The duel state machine, pure (no clock, no I/O): every function takes {@code now} and changes the room in place. The
 * caller reads the room, applies one function, and writes it back with compare-and-set; on a conflict it re-reads and
 * applies again, so two instances ticking the same room never apply a transition twice.
 */
public final class DuelRules {

	/** What happened to an answer. Only {@link #ACCEPTED} changes the room. */
	public enum AnswerResult {

		ACCEPTED, LATE, DUPLICATE, WRONG_QUESTION, NOT_PLAYER, INVALID

	}

	private DuelRules() {
	}

	public static DuelRoom open(String code, DuelRoom.Seat host, String topic, String level,
			List<DuelRoom.Slot> questions, Long reservedFor, long now, DuelSettings settings) {
		DuelRoom room = new DuelRoom();
		room.code = code;
		room.phase = DuelPhase.WAITING;
		room.topic = topic;
		room.level = level;
		room.createdAt = now;
		room.expiresAt = now + settings.maxTime().toMillis();
		room.phaseEndsAt = now + settings.waitingTime().toMillis();
		room.questions.addAll(questions);
		room.host = host;
		room.reservedFor = reservedFor;
		return room;
	}

	/** Takes the second seat. Idempotent for a member already seated. */
	public static boolean join(DuelRoom room, DuelRoom.Seat guest) {
		if (room.isPlayer(guest.id)) {
			return false;
		}
		if (room.phase != DuelPhase.WAITING) {
			throw DuelException.closed();
		}
		if (room.guest != null || (room.reservedFor != null && room.reservedFor != guest.id)) {
			throw DuelException.full();
		}
		room.guest = guest;
		return true;
	}

	/**
	 * An answer of a player to question {@code question}, option {@code shown} as displayed (0-3). Accepted only for the
	 * current question, while its timer runs, once per player. The second answer reveals at once.
	 */
	public static AnswerResult answer(DuelRoom room, long userId, int question, int shown, long now,
			DuelSettings settings) {
		DuelRoom.Seat seat = room.seatOf(userId);
		if (seat == null) {
			return AnswerResult.NOT_PLAYER;
		}
		if (room.phase != DuelPhase.QUESTION || question != room.index) {
			return question < room.index || (question == room.index && room.phase != DuelPhase.QUESTION)
					? AnswerResult.LATE : AnswerResult.WRONG_QUESTION;
		}
		DuelRoom.Slot slot = room.questions.get(question);
		if (shown < 0 || shown >= slot.order.size()) {
			return AnswerResult.INVALID;
		}
		if (seat.answers.containsKey(question)) {
			return AnswerResult.DUPLICATE;
		}
		if (now >= room.phaseEndsAt) {
			return AnswerResult.LATE;
		}
		int pick = slot.order.get(shown);
		long millis = Math.max(0, now - room.questionShownAt);
		boolean correct = pick == slot.answer;
		seat.answers.put(question, new DuelRoom.Answer(pick, millis, correct, settings.points(correct, millis)));
		if (room.host.answers.containsKey(question) && room.guest.answers.containsKey(question)) {
			reveal(room, now, settings);
		}
		return AnswerResult.ACCEPTED;
	}

	/**
	 * Moves the room on by the clock and the players' connections ({@code present}: whether a member has an open
	 * connection). Returns whether anything changed.
	 */
	public static boolean tick(DuelRoom room, long now, LongPredicate present, DuelSettings settings) {
		if (room.phase.over()) {
			return false;
		}
		if (now >= room.expiresAt) {
			cancel(room, room.phase == DuelPhase.WAITING ? "EXPIRED" : "ABANDONED", now);
			return true;
		}
		if (room.phase == DuelPhase.WAITING) {
			if (room.guest == null) {
				if (now >= room.phaseEndsAt) {
					cancel(room, "EXPIRED", now);
					return true;
				}
				return false;
			}
			if (present.test(room.host.id) && present.test(room.guest.id)) {
				room.phase = DuelPhase.COUNTDOWN;
				room.startedAt = now;
				room.phaseEndsAt = now + settings.countdown().toMillis();
				return true;
			}
			if (now >= room.phaseEndsAt) {
				cancel(room, "EXPIRED", now);
				return true;
			}
			return false;
		}
		boolean changed = presence(room, room.host, now, present) | presence(room, room.guest, now, present);
		long grace = settings.reconnectGrace().toMillis();
		boolean hostGone = room.host.goneSince != null && now - room.host.goneSince >= grace;
		boolean guestGone = room.guest.goneSince != null && now - room.guest.goneSince >= grace;
		if (hostGone && guestGone) {
			cancel(room, "ABANDONED", now);
			return true;
		}
		if (hostGone || guestGone) {
			finish(room, "FORFEIT", hostGone ? DuelRoom.GUEST : DuelRoom.HOST, now);
			return true;
		}
		if (now < room.phaseEndsAt) {
			return changed;
		}
		switch (room.phase) {
			case COUNTDOWN -> show(room, 0, now, settings);
			case QUESTION -> reveal(room, now, settings);
			case REVEAL -> {
				if (room.index + 1 < room.questions.size()) {
					show(room, room.index + 1, now, settings);
				}
				else {
					DuelRoom.Seat h = room.host;
					DuelRoom.Seat g = room.guest;
					finish(room, "COMPLETED",
							h.score() == g.score() ? null : h.score() > g.score() ? DuelRoom.HOST : DuelRoom.GUEST, now);
				}
			}
			default -> {
				return changed;
			}
		}
		return true;
	}

	/** Asks for a rematch; the caller opens the new room and stores its code here. */
	public static boolean canRematch(DuelRoom room, long userId) {
		return room.phase == DuelPhase.FINISHED && room.isPlayer(userId);
	}

	private static boolean presence(DuelRoom room, DuelRoom.Seat seat, long now, LongPredicate present) {
		boolean here = present.test(seat.id);
		if (here && seat.goneSince != null) {
			seat.goneSince = null;
			return true;
		}
		if (!here && seat.goneSince == null) {
			seat.goneSince = now;
			return true;
		}
		return false;
	}

	private static void show(DuelRoom room, int index, long now, DuelSettings settings) {
		room.phase = DuelPhase.QUESTION;
		room.index = index;
		room.shown = Math.max(room.shown, index + 1);
		room.questionShownAt = now;
		room.phaseEndsAt = now + settings.questionTime().toMillis();
	}

	/** Time is up (or both answered): who did not answer gets a timed-out answer, then the answer is shown. */
	private static void reveal(DuelRoom room, long now, DuelSettings settings) {
		long millis = settings.questionTime().toMillis();
		room.host.answers.putIfAbsent(room.index, new DuelRoom.Answer(null, millis, false, 0));
		room.guest.answers.putIfAbsent(room.index, new DuelRoom.Answer(null, millis, false, 0));
		room.phase = DuelPhase.REVEAL;
		room.phaseEndsAt = now + settings.revealTime().toMillis();
	}

	private static void finish(DuelRoom room, String reason, Integer winner, long now) {
		room.phase = DuelPhase.FINISHED;
		room.reason = reason;
		room.winnerSeat = winner;
		room.finishedAt = now;
		room.phaseEndsAt = now;
	}

	private static void cancel(DuelRoom room, String reason, long now) {
		room.phase = DuelPhase.CANCELLED;
		room.reason = reason;
		room.finishedAt = now;
		room.phaseEndsAt = now;
	}

}
