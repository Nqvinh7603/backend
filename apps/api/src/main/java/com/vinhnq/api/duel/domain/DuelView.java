package com.vinhnq.api.duel.domain;

import java.util.ArrayList;
import java.util.List;

/**
 * What one viewer may see of a room (the only shape a room leaves the server in). The right option of a question and
 * the opponent's pick appear only once that question is revealed; before that a player sees just whether the opponent
 * answered. A viewer who is not a player sees names, scores and the phase, never questions.
 * @param you the viewer's seat (0 host, 1 guest), null = not a player
 * @param question the current question (QUESTION / REVEAL), without its answer
 * @param rounds every revealed question with the right option and both picks (shown positions)
 */
public record DuelView(String code, String phase, String topic, String level, int total, int index, long phaseEndsAt,
		long serverNow, long expiresAt, Integer you, List<Player> players, Question question, List<Round> rounds,
		Integer winner, String reason, String nextCode, Integer rematchSeat, boolean reserved) {

	public record Player(int seat, String name, String alias, int score, int correct, boolean answered,
			boolean connected) {
	}

	/** order: original option index for each shown position (the web maps its option texts with it). */
	public record Question(int index, String slug, String topic, List<Integer> order, Integer myPick) {
	}

	public record Pick(int seat, Integer shown, boolean correct, int points, long millis) {
	}

	public record Round(int index, String slug, String topic, List<Integer> order, int correct, List<Pick> picks) {
	}

	public static DuelView of(DuelRoom room, Long viewerId, long now) {
		Integer you = viewerId == null ? null : room.seatIndexOf(viewerId);
		List<Player> players = new ArrayList<>();
		for (int s = 0; s < 2; s++) {
			DuelRoom.Seat seat = room.seat(s);
			if (seat != null) {
				players.add(new Player(s, seat.name, seat.alias, revealed(room, seat, true), revealed(room, seat, false),
						room.phase == DuelPhase.QUESTION && seat.answers.containsKey(room.index),
						seat.goneSince == null));
			}
		}
		Question question = null;
		List<Round> rounds = List.of();
		if (you != null) {
			if (room.phase == DuelPhase.QUESTION || room.phase == DuelPhase.REVEAL) {
				DuelRoom.Slot slot = room.questions.get(room.index);
				DuelRoom.Answer mine = room.seat(you).answers.get(room.index);
				Integer myPick = mine == null || mine.pick() == null ? null : slot.order.indexOf(mine.pick());
				question = new Question(room.index, slot.slug, slot.topic, List.copyOf(slot.order), myPick);
			}
			rounds = new ArrayList<>();
			for (int i = 0; i < room.questions.size(); i++) {
				if (room.revealed(i)) {
					rounds.add(round(room, i));
				}
			}
		}
		return new DuelView(room.code, room.phase.name(), room.topic, room.level, room.questions.size(), room.index,
				room.phaseEndsAt, now, room.expiresAt, you, players, question, rounds, room.winnerSeat, room.reason,
				room.nextCode, room.rematchSeat, room.reservedFor != null);
	}

	/**
	 * Points ({@code points}) or right answers over revealed questions only, so neither ever hints at the current
	 * question before its reveal.
	 */
	private static int revealed(DuelRoom room, DuelRoom.Seat seat, boolean points) {
		int n = 0;
		for (var e : seat.answers.entrySet()) {
			if (room.revealed(e.getKey())) {
				n += points ? e.getValue().points() : e.getValue().correct() ? 1 : 0;
			}
		}
		return n;
	}

	private static Round round(DuelRoom room, int i) {
		DuelRoom.Slot slot = room.questions.get(i);
		List<Pick> picks = new ArrayList<>();
		for (int s = 0; s < 2; s++) {
			DuelRoom.Seat seat = room.seat(s);
			DuelRoom.Answer a = seat == null ? null : seat.answers.get(i);
			if (a != null) {
				picks.add(new Pick(s, a.pick() == null ? null : slot.order.indexOf(a.pick()), a.correct(), a.points(),
						a.millis()));
			}
		}
		return new Round(i, slot.slug, slot.topic, List.copyOf(slot.order), slot.shownAnswer(), picks);
	}

}
