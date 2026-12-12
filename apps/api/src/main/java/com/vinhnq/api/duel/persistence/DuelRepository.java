package com.vinhnq.api.duel.persistence;

import com.vinhnq.api.duel.domain.DuelPhase;
import com.vinhnq.api.duel.domain.DuelResult;
import com.vinhnq.api.duel.domain.DuelRoom;
import com.vinhnq.api.shared.domain.ShortName;
import com.vinhnq.api.shared.security.MemberAlias;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Finished duels (quiz_duel + quiz_duel_answer) and the names players show under. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class DuelRepository {

	private final JdbcClient jdbc;

	private final MemberAlias aliases;

	/** Name as on the leaderboard: full name with a public profile and username, else the short name; hidden = none. */
	public Optional<DuelResult.Named> named(long userId) {
		return jdbc.sql("""
				select u.id, u.name, (u.profile_public and u.username is not null) as named, u.leaderboard_hidden
				from app_user u where u.id = :id""")
			.param("id", userId)
			.query((rs, n) -> new DuelResult.Named(rs.getLong("id"), displayName(rs.getString("name"),
					rs.getBoolean("named"), rs.getBoolean("leaderboard_hidden")), aliases.of(rs.getLong("id"))))
			.optional();
	}

	private static String displayName(String name, boolean named, boolean hidden) {
		if (hidden || name == null || name.isBlank()) {
			return null;
		}
		return named ? name : ShortName.of(name);
	}

	/** Stores a finished duel once (the code is unique: a second instance finishing the same room is a no-op). */
	public void save(DuelRoom room) {
		if (room.phase != DuelPhase.FINISHED) {
			return;
		}
		Long id = jdbc.sql("""
				insert into quiz_duel (code, topic, level, host_id, guest_id, host_score, guest_score, winner_seat, reason,
				                       questions, started_at, finished_at)
				values (:code, :topic, :level, :host, :guest, :hostScore, :guestScore, :winner, :reason, :questions,
				        :startedAt, :finishedAt)
				on conflict (code) do nothing
				returning id""")
			.param("code", room.code)
			.param("topic", room.topic)
			.param("level", room.level)
			.param("host", room.host.id)
			.param("guest", room.guest.id)
			.param("hostScore", room.host.score())
			.param("guestScore", room.guest.score())
			.param("winner", room.winnerSeat)
			.param("reason", room.reason)
			.param("questions", room.questions.size())
			.param("startedAt", Timestamp.from(Instant.ofEpochMilli(room.startedAt)))
			.param("finishedAt", Timestamp.from(Instant.ofEpochMilli(room.finishedAt)))
			.query(Long.class)
			.optional()
			.orElse(null);
		if (id == null) {
			return;
		}
		for (int seat = 0; seat < 2; seat++) {
			for (var e : room.seat(seat).answers.entrySet()) {
				DuelRoom.Answer a = e.getValue();
				jdbc.sql("""
						insert into quiz_duel_answer (duel_id, position, seat, slug, pick, correct, millis, points)
						values (:id, :position, :seat, :slug, :pick, :correct, :millis, :points)""")
					.param("id", id)
					.param("position", e.getKey())
					.param("seat", seat)
					.param("slug", room.questions.get(e.getKey()).slug)
					.param("pick", a.pick())
					.param("correct", a.correct())
					.param("millis", a.pick() == null ? null : (int) a.millis())
					.param("points", a.points())
					.update();
			}
		}
	}

	public Optional<DuelResult> result(String code) {
		record Row(long id, String topic, String level, String reason, Integer winner, int questions, Instant started,
				Instant finished, Long hostId, Long guestId, int hostScore, int guestScore) {
		}
		Optional<Row> found = jdbc.sql("""
				select id, topic, level, reason, winner_seat, questions, started_at, finished_at, host_id, guest_id,
				       host_score, guest_score
				from quiz_duel where code = :code""")
			.param("code", code)
			.query((rs, n) -> new Row(rs.getLong("id"), rs.getString("topic"), rs.getString("level"),
					rs.getString("reason"), rs.getObject("winner_seat", Integer.class), rs.getInt("questions"),
					rs.getTimestamp("started_at").toInstant(), rs.getTimestamp("finished_at").toInstant(),
					rs.getObject("host_id", Long.class), rs.getObject("guest_id", Long.class), rs.getInt("host_score"),
					rs.getInt("guest_score")))
			.optional();
		if (found.isEmpty()) {
			return Optional.empty();
		}
		Row row = found.get();
		Map<Integer, List<DuelResult.Pick>> picks = new HashMap<>();
		Map<Integer, String> slugs = new HashMap<>();
		int[] correct = new int[2];
		jdbc.sql("""
				select position, seat, slug, pick, correct, millis, points from quiz_duel_answer
				where duel_id = :id order by position, seat""")
			.param("id", row.id())
			.query((rs, n) -> {
				int position = rs.getInt("position");
				int seat = rs.getInt("seat");
				boolean right = rs.getBoolean("correct");
				correct[seat] += right ? 1 : 0;
				slugs.put(position, rs.getString("slug"));
				picks.computeIfAbsent(position, k -> new ArrayList<>())
					.add(new DuelResult.Pick(seat, right, rs.getInt("points"), rs.getObject("millis", Integer.class),
							rs.getObject("pick") != null));
				return position;
			})
			.list();
		List<DuelResult.Round> rounds = slugs.keySet()
			.stream()
			.sorted()
			.map(p -> new DuelResult.Round(p, slugs.get(p), List.copyOf(picks.get(p))))
			.toList();
		List<DuelResult.Player> players = List.of(player(0, row.hostId(), row.hostScore(), correct[0]),
				player(1, row.guestId(), row.guestScore(), correct[1]));
		return Optional.of(new DuelResult(code, row.topic(), row.level(), row.reason(), row.winner(), row.questions(),
				row.started(), row.finished(), players, rounds));
	}

	private DuelResult.Player player(int seat, Long userId, int score, int correct) {
		DuelResult.Named named = userId == null ? null : named(userId).orElse(null);
		return new DuelResult.Player(seat, userId, named == null ? null : named.name(),
				named == null ? null : named.alias(), score, correct);
	}

	public DuelResult.Stats stats(long userId) {
		return jdbc.sql("""
				select count(*) as played,
				       count(*) filter (where (winner_seat = 0 and host_id = :id) or (winner_seat = 1 and guest_id = :id)) as wins,
				       count(*) filter (where winner_seat is null) as draws
				from quiz_duel where host_id = :id or guest_id = :id""")
			.param("id", userId)
			.query((rs, n) -> {
				int played = rs.getInt("played");
				int wins = rs.getInt("wins");
				int draws = rs.getInt("draws");
				return new DuelResult.Stats(played, wins, played - wins - draws, draws);
			})
			.single();
	}

	public DuelResult.AdminStats adminStats(Instant dayStart, Instant weekStart) {
		return jdbc.sql("""
				select count(*) filter (where finished_at >= :day) as today,
				       count(*) filter (where finished_at >= :day and reason = 'COMPLETED') as completed,
				       count(*) filter (where finished_at >= :day and reason = 'FORFEIT') as forfeit,
				       count(*) as week
				from quiz_duel where finished_at >= :week""")
			.param("day", Timestamp.from(dayStart))
			.param("week", Timestamp.from(weekStart))
			.query((rs, n) -> new DuelResult.AdminStats(rs.getInt("today"), rs.getInt("completed"),
					rs.getInt("forfeit"), rs.getInt("week")))
			.single();
	}

}
