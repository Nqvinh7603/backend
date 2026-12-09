package com.vinhnq.api.leveltest.persistence;

import com.vinhnq.api.leveltest.domain.LevelTest.AdminRow;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.BoardRow;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.HistoryPoint;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTest.Prize;
import com.vinhnq.api.leveltest.domain.LevelTest.Signals;
import com.vinhnq.api.leveltest.domain.LevelTest.Status;
import com.vinhnq.api.leveltest.domain.LevelTest.Tier;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.TestLevel;
import com.vinhnq.api.shared.domain.ShortName;
import com.vinhnq.api.shared.security.MemberAlias;
import java.sql.Array;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** level_test_attempt, level_test_item, level_test_prize and level_test_referral (V46). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestRepository {

	private static final String COLUMNS = """
			a.id, a.public_id, a.user_id, a.lang, a.tier, a.status, a.total, a.started_at, a.mcq_finished_at,
			a.mcq_correct, a.mcq_score, a.code_problem, a.code_started_at, a.code_jobs, a.code_source, a.code_passed,
			a.code_total, a.code_score, a.finished_at, a.seconds, a.score, a.level, a.verified, a.flags, a.focus_losses,
			a.fullscreen_exits, a.paste_attempts, a.max_insert, a.week_start, a.shared_at""";

	/** Members who appear on a board (same rule as the learning leaderboard and the daily challenge). */
	private static final String LISTED = "u.status = 'ACTIVE' and not u.leaderboard_hidden and "
			+ "not exists (select 1 from role r where r.id = u.role_id and r.key in ('OWNER', 'ADMIN'))";

	private static final String NAMED = "u.profile_public and u.username is not null";

	/** Best verified Pro attempt per member in a week. */
	private static final String BEST = """
			select distinct on (a.user_id) a.id, a.user_id, a.public_id, a.score, a.level, a.seconds, a.finished_at
			from level_test_attempt a
			where a.week_start = :week and a.status = 'done' and a.verified and a.tier = 'pro'
			order by a.user_id, a.score desc, a.seconds, a.finished_at
			""";

	private final JdbcClient jdbc;

	private final NamedParameterJdbcTemplate batch;

	private final MemberAlias aliases;

	// --- attempts -------------------------------------------------------------------------------------------

	public Optional<Instant> lastStart(long userId) {
		return jdbc.sql("select max(started_at) from level_test_attempt where user_id = :userId")
			.param("userId", userId)
			.query((rs, n) -> instant(rs, 1))
			.optional()
			.filter(java.util.Objects::nonNull);
	}

	public Optional<Attempt> open(long userId) {
		return jdbc.sql("""
				select id from level_test_attempt where user_id = :userId and status <> 'done'
				order by started_at desc limit 1""")
			.param("userId", userId)
			.query(Long.class)
			.optional()
			.flatMap(this::findById);
	}

	public Optional<Attempt> latestDone(long userId) {
		return jdbc.sql("""
				select id from level_test_attempt where user_id = :userId and status = 'done'
				order by finished_at desc limit 1""")
			.param("userId", userId)
			.query(Long.class)
			.optional()
			.flatMap(this::findById);
	}

	/**
	 * Level and finish time of the member's latest finished, verified (no flags) attempt that went through both rounds
	 * (a Pro / Max attempt with a coding problem); Free round-1-only attempts never count.
	 */
	public Optional<VerifiedLevel> latestVerified(long userId) {
		return jdbc.sql("""
				select level, finished_at from level_test_attempt
				where user_id = :userId and status = 'done' and verified and level is not null
				  and tier = 'pro' and code_problem is not null
				order by finished_at desc limit 1""")
			.param("userId", userId)
			.query((rs, n) -> new VerifiedLevel(TestLevel.fromKey(rs.getString("level")).orElse(TestLevel.JUNIOR),
					instant(rs, "finished_at")))
			.optional();
	}

	public record VerifiedLevel(TestLevel level, Instant at) {
	}

	/** Questions this member got in earlier attempts. */
	public Set<String> seenSlugs(long userId) {
		return new HashSet<>(jdbc.sql("""
				select distinct i.slug from level_test_item i join level_test_attempt a on a.id = i.attempt_id
				where a.user_id = :userId""").param("userId", userId).query(String.class).list());
	}

	/** Coding problems this member got in earlier attempts. */
	public Set<String> usedProblems(long userId) {
		return new HashSet<>(jdbc.sql("""
				select distinct code_problem from level_test_attempt where user_id = :userId and code_problem is not null""")
			.param("userId", userId)
			.query(String.class)
			.list());
	}

	/** Inserts the attempt and its questions; the first question is shown (its clock starts) at {@code now}. */
	public long insert(String publicId, long userId, String lang, Tier tier, List<Drawn> items, Instant now) {
		long id = jdbc.sql("""
				insert into level_test_attempt (public_id, user_id, lang, tier, total, started_at)
				values (:publicId, :userId, :lang, :tier, :total, :now) returning id""")
			.param("publicId", publicId)
			.param("userId", userId)
			.param("lang", lang)
			.param("tier", tier.key())
			.param("total", items.size())
			.param("now", Timestamp.from(now))
			.query(Long.class)
			.single();
		MapSqlParameterSource[] rows = new MapSqlParameterSource[items.size()];
		for (int i = 0; i < items.size(); i++) {
			Drawn d = items.get(i);
			rows[i] = new MapSqlParameterSource().addValue("id", id)
				.addValue("position", i)
				.addValue("slug", d.slug())
				.addValue("topic", d.topic())
				.addValue("area", d.area().key())
				.addValue("level", d.level())
				.addValue("answer", d.answer())
				.addValue("options", "{" + String.join(",", d.options().stream().map(String::valueOf).toList()) + "}")
				.addValue("served", i == 0 ? Timestamp.from(now) : null, java.sql.Types.TIMESTAMP);
		}
		batch.batchUpdate("""
				insert into level_test_item (attempt_id, position, slug, topic, area, level, answer, options, served_at)
				values (:id, :position, :slug, :topic, :area, :level, :answer, cast(:options as smallint[]), :served)""", rows);
		return id;
	}

	public Optional<Attempt> findById(long id) {
		return find("a.id = :key", id);
	}

	public Optional<Attempt> findByPublicId(String publicId) {
		return find("a.public_id = :key", publicId);
	}

	/** Records the answer of a question not answered yet; false when it was answered meanwhile. */
	public boolean answer(long attemptId, int position, Integer pick, Boolean correct, boolean timedOut, Instant at) {
		return jdbc.sql("""
				update level_test_item set pick = cast(:pick as smallint), correct = :correct, timed_out = :timedOut,
				    answered_at = :at
				where attempt_id = :id and position = :position and answered_at is null""")
			.param("pick", pick)
			.param("correct", correct)
			.param("timedOut", timedOut)
			.param("at", Timestamp.from(at))
			.param("id", attemptId)
			.param("position", position)
			.update() == 1;
	}

	/** Starts the clock of a question (first time only). */
	public void serve(long attemptId, int position, Instant at) {
		jdbc.sql("update level_test_item set served_at = :at where attempt_id = :id and position = :position and served_at is null")
			.param("at", Timestamp.from(at))
			.param("id", attemptId)
			.param("position", position)
			.update();
	}

	public boolean finishMcq(long id, int correct, int score, Status next, String problem, Instant at) {
		return jdbc.sql("""
				update level_test_attempt set mcq_finished_at = :at, mcq_correct = :correct, mcq_score = :score,
				    status = :status, code_problem = :problem
				where id = :id and status = 'mcq'""")
			.param("at", Timestamp.from(at))
			.param("correct", correct)
			.param("score", score)
			.param("status", next.key())
			.param("problem", problem)
			.param("id", id)
			.update() == 1;
	}

	/** Raises the stored signals to at least these (they only grow). */
	public void raiseSignals(long id, Signals s) {
		jdbc.sql("""
				update level_test_attempt set focus_losses = greatest(focus_losses, :focus),
				    fullscreen_exits = greatest(fullscreen_exits, :fullscreen), paste_attempts = greatest(paste_attempts, :paste),
				    max_insert = greatest(max_insert, :insert)
				where id = :id and status <> 'done'""")
			.param("focus", s.focusLosses())
			.param("fullscreen", s.fullscreenExits())
			.param("paste", s.pasteAttempts())
			.param("insert", s.maxInsert())
			.param("id", id)
			.update();
	}

	public void startCode(long id, Instant at) {
		jdbc.sql("update level_test_attempt set code_started_at = :at where id = :id and code_started_at is null")
			.param("at", Timestamp.from(at))
			.param("id", id)
			.update();
	}

	public void addCodeRun(long id, UUID job, boolean submit, String source) {
		jdbc.sql("""
				update level_test_attempt set code_source = :source,
				    code_jobs = case when :submit then array_append(code_jobs, cast(:job as uuid)) else code_jobs end
				where id = :id""")
			.param("source", source)
			.param("submit", submit)
			.param("job", job.toString())
			.param("id", id)
			.update();
	}

	public void saveSource(long id, String source) {
		jdbc.sql("update level_test_attempt set code_source = :source where id = :id and status = 'coding'")
			.param("source", source)
			.param("id", id)
			.update();
	}

	public record Final(Integer codePassed, Integer codeTotal, Integer codeScore, int score, TestLevel level,
			boolean verified, List<String> flags, int seconds, LocalDate weekStart) {
	}

	/** Closes the attempt; false when it was closed meanwhile (the first close wins). */
	public boolean finish(long id, Final f, Instant at) {
		return jdbc.sql("""
				update level_test_attempt set status = 'done', finished_at = :at, code_passed = cast(:passed as smallint),
				    code_total = cast(:total as smallint), code_score = cast(:codeScore as smallint), score = :score,
				    level = :level, verified = :verified, flags = cast(:flags as text[]), seconds = :seconds, week_start = :week
				where id = :id and status <> 'done'""")
			.param("at", Timestamp.from(at))
			.param("passed", f.codePassed())
			.param("total", f.codeTotal())
			.param("codeScore", f.codeScore())
			.param("score", f.score())
			.param("level", f.level().key())
			.param("verified", f.verified())
			.param("flags", "{" + String.join(",", f.flags()) + "}")
			.param("seconds", f.seconds())
			.param("week", f.weekStart())
			.param("id", id)
			.update() == 1;
	}

	public boolean markShared(long id, Instant at) {
		return jdbc.sql("update level_test_attempt set shared_at = :at where id = :id and shared_at is null")
			.param("at", Timestamp.from(at))
			.param("id", id)
			.update() == 1;
	}

	/** Latest final sources of other members for the same problem (similarity check). */
	public List<String> otherSources(String problem, long userId, int limit) {
		return jdbc.sql("""
				select code_source from level_test_attempt
				where code_problem = :problem and code_source is not null and user_id <> :userId
				order by id desc limit :limit""")
			.param("problem", problem)
			.param("userId", userId)
			.param("limit", limit)
			.query(String.class)
			.list();
	}

	public List<HistoryPoint> history(long userId, int limit) {
		return jdbc.sql("""
				select public_id, finished_at, level, score, verified, tier from level_test_attempt
				where user_id = :userId and status = 'done' order by finished_at desc limit :limit""")
			.param("userId", userId)
			.param("limit", limit)
			.query((rs, n) -> new HistoryPoint(rs.getString("public_id"), instant(rs, "finished_at"),
					TestLevel.fromKey(rs.getString("level")).orElse(TestLevel.JUNIOR), rs.getInt("score"),
					rs.getBoolean("verified"), Tier.fromKey(rs.getString("tier"))))
			.list();
	}

	// --- weekly board ---------------------------------------------------------------------------------------

	/** The best verified Pro attempt of each listed member in the week, by score then shorter time. */
	public List<BoardRow> board(LocalDate week, int limit) {
		return jdbc.sql("""
				with b as (%s)
				select row_number() over (order by b.score desc, b.seconds, b.finished_at, b.user_id) as rank,
				       u.id, (%s) as named, u.username, u.name, u.avatar_url, b.public_id, b.score, b.level, b.seconds
				from b join app_user u on u.id = b.user_id
				where %s
				order by b.score desc, b.seconds, b.finished_at, b.user_id
				limit :limit""".formatted(BEST, NAMED, LISTED))
			.param("week", week)
			.param("limit", limit)
			.query((rs, n) -> {
				String name = rs.getString("name");
				boolean hasName = name != null && !name.isBlank();
				boolean named = rs.getBoolean("named");
				return new BoardRow(rs.getInt("rank"), rs.getLong("id"), named ? rs.getString("username") : null,
						!hasName ? null : named ? name : ShortName.of(name), hasName ? rs.getString("avatar_url") : null,
						aliases.of(rs.getLong("id")), rs.getString("public_id"), rs.getInt("score"),
						TestLevel.fromKey(rs.getString("level")).orElse(TestLevel.JUNIOR), rs.getInt("seconds"));
			})
			.list();
	}

	// --- prizes ---------------------------------------------------------------------------------------------

	/** @return the new prize id, empty when this (week, rank) was already given */
	public Optional<Long> insertPrize(LocalDate week, int rank, long attemptId, long userId, Instant at) {
		return jdbc.sql("""
				insert into level_test_prize (week_start, rank, attempt_id, user_id, granted_at)
				values (:week, :rank, :attemptId, :userId, :at)
				on conflict (week_start, rank) do nothing returning id""")
			.param("week", week)
			.param("rank", rank)
			.param("attemptId", attemptId)
			.param("userId", userId)
			.param("at", Timestamp.from(at))
			.query(Long.class)
			.optional();
	}

	public void setPrizeEntitlement(long prizeId, Long entitlementId) {
		jdbc.sql("update level_test_prize set entitlement_id = :e where id = :id")
			.param("e", entitlementId)
			.param("id", prizeId)
			.update();
	}

	public boolean revokePrize(long prizeId, long by, String reason, Instant at) {
		return jdbc.sql("""
				update level_test_prize set revoked_at = :at, revoked_by = :by, revoke_reason = :reason
				where id = :id and revoked_at is null""")
			.param("at", Timestamp.from(at))
			.param("by", by)
			.param("reason", reason)
			.param("id", prizeId)
			.update() == 1;
	}

	public Optional<Prize> findPrize(long id) {
		return prizes("p.id = :id", id, 1).stream().findFirst();
	}

	public List<Prize> recentPrizes(int limit) {
		return prizes("true", 0, limit);
	}

	private List<Prize> prizes(String where, long id, int limit) {
		return jdbc.sql("""
				select p.id, p.week_start, p.rank, p.attempt_id, a.public_id, p.user_id, u.email, u.name, a.score,
				       p.entitlement_id, p.granted_at, p.revoked_at, p.revoke_reason
				from level_test_prize p join level_test_attempt a on a.id = p.attempt_id join app_user u on u.id = p.user_id
				where %s order by p.week_start desc, p.rank limit :limit""".formatted(where))
			.param("id", id)
			.param("limit", limit)
			.query((rs, n) -> new Prize(rs.getLong("id"), rs.getObject("week_start", Date.class).toLocalDate(),
					rs.getInt("rank"), rs.getLong("attempt_id"), rs.getString("public_id"), rs.getLong("user_id"),
					rs.getString("email"), rs.getString("name"), rs.getInt("score"),
					rs.getObject("entitlement_id", Long.class), instant(rs, "granted_at"), instant(rs, "revoked_at"),
					rs.getString("revoke_reason")))
			.list();
	}

	// --- admin and referrals --------------------------------------------------------------------------------

	/** Attempts newest first (keyset by id), optionally only flagged ones. */
	public List<AdminRow> adminPage(boolean flaggedOnly, Long beforeId, int limit) {
		return jdbc.sql("""
				select a.id, a.public_id, a.user_id, u.email, a.tier, a.status, a.score, a.level, a.verified, a.flags,
				       a.focus_losses, a.fullscreen_exits, a.paste_attempts, a.max_insert, a.started_at, a.finished_at, a.seconds
				from level_test_attempt a join app_user u on u.id = a.user_id
				where (cast(:before as bigint) is null or a.id < :before) and (not :flagged or cardinality(a.flags) > 0)
				order by a.id desc limit :limit""")
			.param("before", beforeId)
			.param("flagged", flaggedOnly)
			.param("limit", limit)
			.query((rs, n) -> new AdminRow(rs.getLong("id"), rs.getString("public_id"), rs.getLong("user_id"),
					rs.getString("email"), rs.getString("tier"), rs.getString("status"), rs.getObject("score", Integer.class),
					TestLevel.fromKey(rs.getString("level")).orElse(null), rs.getBoolean("verified"), strings(rs.getArray("flags")),
					signals(rs), instant(rs, "started_at"), instant(rs, "finished_at"), rs.getObject("seconds", Integer.class)))
			.list();
	}

	/** A new account that came from a shared result; false when already recorded. */
	public boolean recordReferral(long userId, long sharerId, long attemptId, Instant at) {
		return jdbc.sql("""
				insert into level_test_referral (user_id, sharer_id, attempt_id, created_at)
				values (:userId, :sharerId, :attemptId, :at) on conflict (user_id) do nothing""")
			.param("userId", userId)
			.param("sharerId", sharerId)
			.param("attemptId", attemptId)
			.param("at", Timestamp.from(at))
			.update() == 1;
	}

	public long referralsOf(long sharerId) {
		return jdbc.sql("select count(*) from level_test_referral where sharer_id = :id")
			.param("id", sharerId)
			.query(Long.class)
			.single();
	}

	// --- mapping --------------------------------------------------------------------------------------------

	private Optional<Attempt> find(String where, Object key) {
		return jdbc.sql("select " + COLUMNS + " from level_test_attempt a where " + where)
			.param("key", key)
			.query((rs, n) -> attempt(rs))
			.optional()
			.map(a -> new Attempt(a.id(), a.publicId(), a.userId(), a.lang(), a.tier(), a.status(), a.total(),
					a.startedAt(), a.mcqFinishedAt(), a.mcqCorrect(), a.mcqScore(), a.codeProblem(), a.codeStartedAt(),
					a.codeJobs(), a.codeSource(), a.codePassed(), a.codeTotal(), a.codeScore(), a.finishedAt(),
					a.seconds(), a.score(), a.level(), a.verified(), a.flags(), a.signals(), a.weekStart(), a.sharedAt(),
					items(a.id())));
	}

	private List<Item> items(long attemptId) {
		return jdbc.sql("""
				select position, slug, topic, area, level, answer, options, served_at, answered_at, pick, correct, timed_out
				from level_test_item where attempt_id = :id order by position""")
			.param("id", attemptId)
			.query((rs, n) -> new Item(rs.getInt("position"), rs.getString("slug"), rs.getString("topic"),
					LevelTestArea.fromKey(rs.getString("area")).orElse(LevelTestArea.JAVA), rs.getString("level"),
					rs.getInt("answer"), ints(rs.getArray("options")), instant(rs, "served_at"),
					instant(rs, "answered_at"), rs.getObject("pick", Integer.class),
					rs.getObject("correct", Boolean.class), rs.getBoolean("timed_out")))
			.list();
	}

	private static Attempt attempt(ResultSet rs) throws SQLException {
		Array jobs = rs.getArray("code_jobs");
		List<UUID> codeJobs = jobs == null ? List.of()
				: Arrays.stream((Object[]) jobs.getArray()).map(o -> UUID.fromString(o.toString())).toList();
		Date week = rs.getDate("week_start");
		return new Attempt(rs.getLong("id"), rs.getString("public_id"), rs.getLong("user_id"), rs.getString("lang"),
				Tier.fromKey(rs.getString("tier")), Status.fromKey(rs.getString("status")), rs.getInt("total"),
				instant(rs, "started_at"), instant(rs, "mcq_finished_at"), rs.getObject("mcq_correct", Integer.class),
				rs.getObject("mcq_score", Integer.class), rs.getString("code_problem"), instant(rs, "code_started_at"),
				codeJobs, rs.getString("code_source"), rs.getObject("code_passed", Integer.class),
				rs.getObject("code_total", Integer.class), rs.getObject("code_score", Integer.class),
				instant(rs, "finished_at"), rs.getObject("seconds", Integer.class), rs.getObject("score", Integer.class),
				TestLevel.fromKey(rs.getString("level")).orElse(null), rs.getBoolean("verified"),
				strings(rs.getArray("flags")), signals(rs), week == null ? null : week.toLocalDate(),
				instant(rs, "shared_at"), List.of());
	}

	private static Signals signals(ResultSet rs) throws SQLException {
		return new Signals(rs.getInt("focus_losses"), rs.getInt("fullscreen_exits"), rs.getInt("paste_attempts"),
				rs.getInt("max_insert"));
	}

	private static List<String> strings(Array array) throws SQLException {
		return array == null ? List.of() : Arrays.stream((Object[]) array.getArray()).map(Object::toString).toList();
	}

	private static List<Integer> ints(Array array) throws SQLException {
		return array == null ? List.of()
				: Arrays.stream((Object[]) array.getArray()).map(o -> ((Number) o).intValue()).toList();
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

	private static Instant instant(ResultSet rs, int column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
