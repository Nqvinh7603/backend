package com.vinhnq.api.aiinterview.persistence;

import com.vinhnq.api.aiinterview.domain.AiSpend;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** ai_call, ai_spend_month, ai_control and ai_rate (V67): what the AI costs, the kill switch, call spacing. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AiUsageRepository {

	private final JdbcClient jdbc;

	/**
	 * Locks the member's rate row (created on first use) for this transaction: one grading decision per member at a
	 * time. @return when the member's last call was made ({@link Instant#EPOCH} the first time)
	 */
	public Instant lockRate(long userId) {
		jdbc.sql("insert into ai_rate (user_id, last_at) values (:u, 'epoch') on conflict do nothing")
			.param("u", userId)
			.update();
		return jdbc.sql("select last_at from ai_rate where user_id = :u for update")
			.param("u", userId)
			.query((rs, n) -> rs.getTimestamp(1).toInstant())
			.single();
	}

	public void touchRate(long userId, Instant at) {
		jdbc.sql("update ai_rate set last_at = :at where user_id = :u")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.update();
	}

	/**
	 * Ends the hold a running call put on the rate row ({@code heldUntil}, set with {@link #touchRate}): the last call
	 * is {@code at} again. Does nothing when a newer call holds the row.
	 */
	public void releaseRate(long userId, Instant heldUntil, Instant at) {
		jdbc.sql("update ai_rate set last_at = :at where user_id = :u and last_at = :held")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.param("held", Timestamp.from(heldUntil))
			.update();
	}

	/**
	 * What a call belongs to: the session question a grading call graded (null for chat) and the member's tier at the
	 * call.
	 */
	public record CallRef(Long sessionId, Integer position, String tier) {

		public static CallRef chat(String tier) {
			return new CallRef(null, null, tier);
		}

	}

	/** One call in the log and in the month's totals (same transaction). */
	public void record(Long userId, String model, String kind, String outcome, TokenUsage usage, BigDecimal cost,
			String refusalCategory, LocalDate day, Instant at, CallRef ref) {
		LocalDate month = day.withDayOfMonth(1);
		jdbc.sql("""
				insert into ai_call (user_id, model, kind, outcome, input_tokens, output_tokens, cache_write_tokens,
				                     cache_read_tokens, cost_usd, refusal_category, local_day, local_month, created_at,
				                     session_id, position, tier)
				values (:u, :m, :k, :o, :i, :out, :cw, :cr, :c, :rc, :day, :month, :at, :sid, :pos, :tier)
				""")
			.param("u", userId)
			.param("m", model)
			.param("k", kind)
			.param("o", outcome)
			.param("i", usage.input())
			.param("out", usage.output())
			.param("cw", usage.cacheWrite())
			.param("cr", usage.cacheRead())
			.param("c", cost)
			.param("rc", refusalCategory == null ? null : refusalCategory.substring(0, Math.min(40, refusalCategory.length())))
			.param("day", day)
			.param("month", month)
			.param("at", Timestamp.from(at))
			.param("sid", ref == null ? null : ref.sessionId())
			.param("pos", ref == null ? null : ref.position())
			.param("tier", ref == null ? null : ref.tier())
			.update();
		jdbc.sql("""
				insert into ai_spend_month (month, cost_usd, calls, refusals) values (:month, :c, 1, :r)
				on conflict (month) do update set cost_usd = ai_spend_month.cost_usd + excluded.cost_usd,
				    calls = ai_spend_month.calls + 1, refusals = ai_spend_month.refusals + excluded.refusals
				""")
			.param("month", month)
			.param("c", cost)
			.param("r", "REFUSED".equals(outcome) ? 1 : 0)
			.update();
	}

	/**
	 * Locks the member's rate row like {@link #lockRate}. @return when the member's last chat message was sent
	 * ({@link Instant#EPOCH} the first time)
	 */
	public Instant lockChatRate(long userId) {
		jdbc.sql("insert into ai_rate (user_id, last_at) values (:u, 'epoch') on conflict do nothing")
			.param("u", userId)
			.update();
		return jdbc.sql("select chat_last_at from ai_rate where user_id = :u for update")
			.param("u", userId)
			.query((rs, n) -> rs.getTimestamp(1).toInstant())
			.single();
	}

	public void touchChatRate(long userId, Instant at) {
		jdbc.sql("update ai_rate set chat_last_at = :at where user_id = :u")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.update();
	}

	/** {@link #releaseRate} for chat. */
	public void releaseChatRate(long userId, Instant heldUntil, Instant at) {
		jdbc.sql("update ai_rate set chat_last_at = :at where user_id = :u and chat_last_at = :held")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.param("held", Timestamp.from(heldUntil))
			.update();
	}

	/** The member's answered chat messages of the day (OK CHAT calls, and TRUNCATED: part of an answer was shown): the "Hỏi Otto" quota. */
	public int chatsOn(long userId, LocalDate day) {
		return jdbc.sql("select count(*) from ai_call where user_id = :u and local_day = :d and outcome in ('OK', 'TRUNCATED') and kind = 'CHAT'")
			.param("u", userId)
			.param("d", day)
			.query(Integer.class)
			.single();
	}

	/** Today's cost of chat calls only (chat's sub-budget). */
	public BigDecimal chatDayCost(LocalDate day) {
		return jdbc.sql("select coalesce(sum(cost_usd), 0) from ai_call where local_day = :d and kind = 'CHAT'")
			.param("d", day)
			.query(BigDecimal.class)
			.single();
	}

	/** This month's chat calls and their cost (the admin panel). */
	public MonthTotals chatTotals(LocalDate month) {
		return jdbc.sql("""
				select coalesce(sum(cost_usd), 0), count(*), count(*) filter (where outcome = 'REFUSED')
				from ai_call where local_month = :m and kind = 'CHAT'
				""")
			.param("m", month)
			.query((rs, n) -> new MonthTotals(rs.getBigDecimal(1), rs.getInt(2), rs.getInt(3)))
			.single();
	}

	/** The member's graded answers of the day (OK grading calls): the daily quota. Chat calls never count here. */
	public int gradedOn(long userId, LocalDate day) {
		return jdbc.sql("select count(*) from ai_call where user_id = :u and local_day = :d and outcome = 'OK' and kind in ('ANSWER', 'FOLLOW')")
			.param("u", userId)
			.param("d", day)
			.query(Integer.class)
			.single();
	}

	public BigDecimal dayCost(LocalDate day) {
		return jdbc.sql("select coalesce(sum(cost_usd), 0) from ai_call where local_day = :d")
			.param("d", day)
			.query(BigDecimal.class)
			.single();
	}

	public BigDecimal monthCost(LocalDate month) {
		return jdbc.sql("select cost_usd from ai_spend_month where month = :m")
			.param("m", month)
			.query(BigDecimal.class)
			.optional()
			.orElse(BigDecimal.ZERO);
	}

	public record MonthTotals(BigDecimal cost, int calls, int refusals) {
	}

	public MonthTotals totals(LocalDate month) {
		return jdbc.sql("select cost_usd, calls, refusals from ai_spend_month where month = :m")
			.param("m", month)
			.query((rs, n) -> new MonthTotals(rs.getBigDecimal(1), rs.getInt(2), rs.getInt(3)))
			.optional()
			.orElse(new MonthTotals(BigDecimal.ZERO, 0, 0));
	}

	public List<AiSpend.TopUser> topUsers(LocalDate month, int limit) {
		return jdbc.sql("""
				select c.user_id, u.email, u.name, count(*) as calls, sum(c.cost_usd) as cost
				from ai_call c left join app_user u on u.id = c.user_id
				where c.local_month = :m and c.user_id is not null
				group by c.user_id, u.email, u.name order by cost desc, calls desc limit :l
				""")
			.param("m", month)
			.param("l", limit)
			.query((rs, n) -> new AiSpend.TopUser(rs.getLong("user_id"), rs.getString("email"), rs.getString("name"),
					rs.getInt("calls"), rs.getBigDecimal("cost")))
			.list();
	}

	public boolean paused() {
		return jdbc.sql("select paused from ai_control where id = 1").query(Boolean.class).single();
	}

	public void setPaused(boolean paused, long by, Instant at) {
		jdbc.sql("update ai_control set paused = :p, updated_by = :by, updated_at = :at where id = 1")
			.param("p", paused)
			.param("by", by)
			.param("at", Timestamp.from(at))
			.update();
	}

}
