package com.vinhnq.api.duel;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.duel.domain.DuelException;
import com.vinhnq.api.duel.domain.DuelPhase;
import com.vinhnq.api.duel.domain.DuelRoom;
import com.vinhnq.api.duel.domain.DuelRules;
import com.vinhnq.api.duel.domain.DuelRules.AnswerResult;
import com.vinhnq.api.duel.domain.DuelSettings;
import com.vinhnq.api.duel.domain.DuelView;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** The duel state machine without Spring: transitions, scoring, refusals and what a view may show. */
class DuelRulesTest {

	static final DuelSettings S = DuelSettings.DEFAULT;

	static final long T0 = 1_000_000;

	/** Five questions; the right option is original index 2, shown at position 1 (order 3, 2, 0, 1). */
	static DuelRoom room() {
		List<DuelRoom.Slot> slots = IntStream.range(0, 5)
			.mapToObj(i -> new DuelRoom.Slot("q" + i, "jvm", 2, List.of(3, 2, 0, 1)))
			.toList();
		DuelRoom room = DuelRules.open("abc234", new DuelRoom.Seat(1, "Host", "AAAAAA"), null, null, slots, null, T0, S);
		DuelRules.join(room, new DuelRoom.Seat(2, null, "BBBBBB"));
		return room;
	}

	/** Both connected: countdown, then the first question. Returns the time question 0 was shown. */
	static long start(DuelRoom room) {
		assertThat(DuelRules.tick(room, T0, id -> true, S)).isTrue();
		assertThat(room.phase).isEqualTo(DuelPhase.COUNTDOWN);
		long shown = T0 + S.countdown().toMillis();
		DuelRules.tick(room, shown, id -> true, S);
		assertThat(room.phase).isEqualTo(DuelPhase.QUESTION);
		return shown;
	}

	@Test
	void givenRightAnswer_whenFaster_thenMorePoints() {
		assertThat(S.points(true, 0)).isEqualTo(200);
		assertThat(S.points(true, 7_500)).isEqualTo(150);
		assertThat(S.points(true, 15_000)).isEqualTo(100);
		assertThat(S.points(false, 0)).isZero();
	}

	/**
	 * Given two seated players, when both answer every question (host right fast, guest wrong), then each answer pair
	 * reveals at once, the game ends after five reveals and the host wins with five right.
	 */
	@Test
	void givenTwoPlayers_whenFullGame_thenHostWins() {
		DuelRoom room = room();
		long t = start(room);
		for (int q = 0; q < 5; q++) {
			assertThat(DuelRules.answer(room, 1, q, 1, t + 1000, S)).isEqualTo(AnswerResult.ACCEPTED);
			assertThat(room.phase).isEqualTo(DuelPhase.QUESTION);
			assertThat(DuelRules.answer(room, 2, q, 0, t + 2000, S)).isEqualTo(AnswerResult.ACCEPTED);
			assertThat(room.phase).isEqualTo(DuelPhase.REVEAL);
			t = t + 2000 + S.revealTime().toMillis();
			DuelRules.tick(room, t, id -> true, S);
		}
		assertThat(room.phase).isEqualTo(DuelPhase.FINISHED);
		assertThat(room.reason).isEqualTo("COMPLETED");
		assertThat(room.winnerSeat).isEqualTo(DuelRoom.HOST);
		assertThat(room.host.correctCount()).isEqualTo(5);
		assertThat(room.guest.score()).isZero();
	}

	@Test
	void givenAnswered_whenAnsweredAgainOrLateOrWrongQuestion_thenRefused() {
		DuelRoom room = room();
		long t = start(room);
		assertThat(DuelRules.answer(room, 1, 0, 1, t + 100, S)).isEqualTo(AnswerResult.ACCEPTED);
		assertThat(DuelRules.answer(room, 1, 0, 2, t + 200, S)).isEqualTo(AnswerResult.DUPLICATE);
		assertThat(DuelRules.answer(room, 2, 1, 1, t + 200, S)).isEqualTo(AnswerResult.WRONG_QUESTION);
		assertThat(DuelRules.answer(room, 2, 0, 9, t + 200, S)).isEqualTo(AnswerResult.INVALID);
		assertThat(DuelRules.answer(room, 3, 0, 1, t + 200, S)).isEqualTo(AnswerResult.NOT_PLAYER);
		assertThat(DuelRules.answer(room, 2, 0, 1, t + S.questionTime().toMillis(), S)).isEqualTo(AnswerResult.LATE);
		assertThat(room.guest.answers).isEmpty();
	}

	/** Given one player answered, the view never shows the right option, the opponent's pick or new points. */
	@Test
	void givenOneAnswer_whenViewed_thenNoAnswerLeaksBeforeReveal() {
		DuelRoom room = room();
		long t = start(room);
		DuelRules.answer(room, 1, 0, 1, t + 100, S);
		DuelView forGuest = DuelView.of(room, 2L, t + 200);
		assertThat(forGuest.rounds()).isEmpty();
		assertThat(forGuest.question().myPick()).isNull();
		assertThat(forGuest.players().get(0).answered()).isTrue();
		assertThat(forGuest.players().get(0).score()).isZero();
		assertThat(forGuest.players().get(0).correct()).isZero();
		assertThat(DuelView.of(room, null, t).question()).isNull();

		DuelRules.tick(room, t + S.questionTime().toMillis(), id -> true, S); // time up: guest timed out
		DuelView revealed = DuelView.of(room, 2L, t + S.questionTime().toMillis());
		assertThat(room.phase).isEqualTo(DuelPhase.REVEAL);
		assertThat(revealed.rounds()).singleElement().satisfies(r -> {
			assertThat(r.correct()).isEqualTo(1);
			assertThat(r.picks()).extracting(DuelView.Pick::shown).containsExactly(1, null);
		});
		assertThat(revealed.players().get(0).score()).isPositive();
	}

	@Test
	void givenPlayerGone_whenWithinGrace_thenGameGoesOn_elseForfeit() {
		DuelRoom room = room();
		long t = start(room);
		DuelRules.tick(room, t + 100, id -> id != 2, S);
		assertThat(room.guest.goneSince).isEqualTo(t + 100);
		DuelRules.tick(room, t + 100 + S.reconnectGrace().toMillis() - 1, id -> true, S);
		assertThat(room.guest.goneSince).isNull();
		assertThat(room.phase.live()).isTrue();

		DuelRules.tick(room, t + 2000, id -> id != 2, S);
		DuelRules.tick(room, t + 2000 + S.reconnectGrace().toMillis(), id -> id != 2, S);
		assertThat(room.phase).isEqualTo(DuelPhase.FINISHED);
		assertThat(room.reason).isEqualTo("FORFEIT");
		assertThat(room.winnerSeat).isEqualTo(DuelRoom.HOST);
	}

	@Test
	void givenNobodyJoined_whenWaitingTimeOver_thenCancelled() {
		DuelRoom room = DuelRules.open("abc234", new DuelRoom.Seat(1, null, "A"), null, null, List.of(), null, T0, S);
		assertThat(DuelRules.tick(room, T0 + 1000, id -> true, S)).isFalse();
		DuelRules.tick(room, T0 + S.waitingTime().toMillis(), id -> true, S);
		assertThat(room.phase).isEqualTo(DuelPhase.CANCELLED);
		assertThat(room.reason).isEqualTo("EXPIRED");
	}

	@Test
	void givenFullOrReservedRoom_whenAnotherJoins_thenRefused() {
		DuelRoom room = room();
		assertThatThrownBy(() -> DuelRules.join(room, new DuelRoom.Seat(3, null, "C")))
			.isInstanceOfSatisfying(DuelException.class, e -> assertThat(e.code()).isEqualTo(DuelException.FULL));
		assertThat(DuelRules.join(room, new DuelRoom.Seat(2, null, "B"))).isFalse(); // idempotent

		DuelRoom rematch = DuelRules.open("xyz234", new DuelRoom.Seat(1, null, "A"), null, null, List.of(), 2L, T0, S);
		assertThatThrownBy(() -> DuelRules.join(rematch, new DuelRoom.Seat(3, null, "C")))
			.isInstanceOf(DuelException.class);
		assertThat(DuelRules.join(rematch, new DuelRoom.Seat(2, null, "B"))).isTrue();
	}

}
