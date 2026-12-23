package com.vinhnq.api.pro.persistence;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Real numbers for /pro and checkout (13/12/2026), counted in the database. Staff accounts (rank above member) never
 * count. Other modules' tables (AI interview items, solved exercises, lab attempts) are read as plain tables, like
 * {@link CheckoutSignalsRepository} reads the study plan, so the modules stay acyclic.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SiteProofRepository {

	private static final String MEMBER = " join app_user u%1$s on u%1$s.id = %1$s.user_id"
			+ " join role ro%1$s on ro%1$s.id = u%1$s.role_id and ro%1$s.rank <= :memberRank";

	private final JdbcClient jdbc;

	/** Active member accounts. */
	public long members() {
		return jdbc.sql("""
				select count(*) from app_user u join role ro on ro.id = u.role_id and ro.rank <= :memberRank
				where u.status = 'ACTIVE'""")
			.param("memberRank", OrderReminderRepository.MEMBER_RANK)
			.query(Long.class)
			.single();
	}

	/** Answers the AI graded since {@code since} (each answered interview item once). */
	public long gradedSince(Instant since) {
		return jdbc.sql("select count(*) from ai_interview_item i join ai_interview_session s on s.id = i.session_id"
				+ member("s") + " where i.answered_at >= :since and i.score is not null")
			.param("since", Rows.ts(since))
			.param("memberRank", OrderReminderRepository.MEMBER_RANK)
			.query(Long.class)
			.single();
	}

	/**
	 * Exercises and labs passed since {@code since}: exercises solved for the first time, incident labs resolved, AWS
	 * labs passed (one per member and lab).
	 */
	public long passedSince(Instant since) {
		return jdbc.sql("select (select count(*) from code_solved c" + member("c") + " where c.solved_at >= :since)"
				+ " + (select count(*) from incident_lab_attempt a" + member("a")
				+ " where a.status = 'RESOLVED' and a.finished_at >= :since)"
				+ " + (select count(distinct (r.user_id, r.lab)) from aws_lab_run r" + member("r")
				+ " where r.passed and r.finished_at >= :since)")
			.param("since", Rows.ts(since))
			.param("memberRank", OrderReminderRepository.MEMBER_RANK)
			.query(Long.class)
			.single();
	}

	/** Members who ever paid for Pro or Max (a CONFIRMED order with time; notebook-only and course orders left out). */
	public long paidMembers() {
		return jdbc.sql("select count(distinct x.user_id) from payment_order x" + member("x")
				+ " where x.status = 'CONFIRMED' and ((x.notebook is null and x.course is null) or x.months > 0 or x.days > 0)")
			.param("memberRank", OrderReminderRepository.MEMBER_RANK)
			.query(Long.class)
			.single();
	}

	/** Joins the owner of the {@code alias} row and keeps members only (no staff). */
	private static String member(String alias) {
		return MEMBER.formatted(alias);
	}

}
