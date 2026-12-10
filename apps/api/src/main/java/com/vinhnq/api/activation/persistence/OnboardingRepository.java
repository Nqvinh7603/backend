package com.vinhnq.api.activation.persistence;

import com.vinhnq.api.activation.domain.OnboardingStep;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * onboarding rows, plus read-only checks of the real progress tables (user_progress, code_progress, code_job) that say
 * whether a step was done.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OnboardingRepository {

	public record Row(Instant createdAt, Instant answerAt, Instant codeAt, Instant simulationAt, Instant completedAt,
			Instant dismissedAt) {
	}

	private final JdbcClient jdbc;

	/** The member's sign-up time and onboarding row (all step times null when there is no row yet). */
	public Optional<Row> find(long userId) {
		return jdbc.sql("""
				select u.created_at, o.answer_at, o.code_at, o.simulation_at, o.completed_at, o.dismissed_at
				from app_user u left join onboarding o on o.user_id = u.id where u.id = :u
				""")
			.param("u", userId)
			.query((rs, n) -> new Row(instant(rs.getTimestamp("created_at")), instant(rs.getTimestamp("answer_at")),
					instant(rs.getTimestamp("code_at")), instant(rs.getTimestamp("simulation_at")),
					instant(rs.getTimestamp("completed_at")), instant(rs.getTimestamp("dismissed_at"))))
			.optional();
	}

	public void ensure(long userId) {
		jdbc.sql("insert into onboarding (user_id) values (:u) on conflict (user_id) do nothing").param("u", userId).update();
	}

	/** @return true when this call marked the step (first time) */
	public boolean mark(long userId, OnboardingStep step, Instant at) {
		String column = switch (step) {
			case ANSWER -> "answer_at";
			case CODE -> "code_at";
			case SIMULATION -> "simulation_at";
		};
		return jdbc.sql("update onboarding set " + column + " = :at where user_id = :u and " + column + " is null")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.update() == 1;
	}

	/** Sets completed_at once all three steps are done. @return true when this call completed it */
	public boolean completeIfDone(long userId, Instant at) {
		return jdbc.sql("""
				update onboarding set completed_at = :at
				where user_id = :u and completed_at is null
				  and answer_at is not null and code_at is not null and simulation_at is not null
				""").param("at", Timestamp.from(at)).param("u", userId).update() == 1;
	}

	public void dismiss(long userId, Instant at) {
		jdbc.sql("update onboarding set dismissed_at = coalesce(dismissed_at, :at) where user_id = :u")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.update();
	}

	/**
	 * The onboarding flow of a member: level and goal (null = none), when the level was answered or skipped, when the
	 * whole flow was finished or skipped, and when they first opened Pro content (null = not yet).
	 */
	public record WelcomeRow(String level, String goal, Instant welcomeAt, Instant onboardedAt, Instant proOpenedAt) {
	}

	public Optional<WelcomeRow> welcome(long userId) {
		return jdbc.sql("select level, goal, welcome_at, onboarded_at, pro_opened_at from onboarding where user_id = :u")
			.param("u", userId)
			.query((rs, n) -> new WelcomeRow(rs.getString("level"), rs.getString("goal"),
					instant(rs.getTimestamp("welcome_at")), instant(rs.getTimestamp("onboarded_at")),
					instant(rs.getTimestamp("pro_opened_at"))))
			.optional();
	}

	/** Sets the goal (null keeps an earlier answer). */
	public void saveGoal(long userId, String goal) {
		jdbc.sql("update onboarding set goal = coalesce(cast(:goal as varchar), goal) where user_id = :u")
			.param("goal", goal)
			.param("u", userId)
			.update();
	}

	/** Finishes (or skips) the onboarding flow. @return true when this call finished it (first time) */
	public boolean markOnboarded(long userId, Instant at) {
		return jdbc.sql("update onboarding set onboarded_at = :at where user_id = :u and onboarded_at is null")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.update() == 1;
	}

	/** The member opened Pro content themselves (kept once: the first time). */
	public void markProOpened(long userId, Instant at) {
		jdbc.sql("update onboarding set pro_opened_at = coalesce(pro_opened_at, :at) where user_id = :u")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.update();
	}

	/** Answers (level set) or skips (level null keeps any earlier answer) the welcome step. */
	public void saveWelcome(long userId, String level, Instant at) {
		jdbc.sql("""
				update onboarding set level = coalesce(cast(:level as varchar), level), welcome_at = coalesce(welcome_at, :at)
				where user_id = :u
				""").param("level", level).param("at", Timestamp.from(at)).param("u", userId).update();
	}

	/** Claims the one welcome mail of a member. @return true when this call claimed it (first time) */
	public boolean claimWelcomeMail(long userId, Instant at) {
		return jdbc.sql("insert into welcome_mail (user_id, sent_at) values (:u, :at) on conflict (user_id) do nothing")
			.param("at", Timestamp.from(at))
			.param("u", userId)
			.update() == 1;
	}

	/** Step (a): at least one card (a learned / reviewed interview answer) in the synced progress store. */
	public boolean hasLearnedCard(long userId) {
		return jdbc.sql("""
				select exists (select 1 from user_progress
				               where user_id = :u and jsonb_typeof(data -> 'cards') = 'object' and data -> 'cards' <> '{}'::jsonb)
				""").param("u", userId).query(Boolean.class).single();
	}

	/** Step (b): ran the examples of any exercise (code_progress outlives the run purge; code_job covers ungraded runs). */
	public boolean hasRunCode(long userId) {
		return jdbc.sql("""
				select exists (select 1 from code_progress where user_id = :u and runs > 0)
				    or exists (select 1 from code_job where user_id = :u and mode = 'RUN')
				""").param("u", userId).query(Boolean.class).single();
	}

	private static Instant instant(Timestamp ts) {
		return ts == null ? null : ts.toInstant();
	}

}
