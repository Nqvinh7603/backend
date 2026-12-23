package com.vinhnq.api.pro.persistence;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Read-only facts the checkout shows next to the plans (13/12/2026): how many members really paid for Pro lately, and
 * the member's interview date from their prep plan ({@code study_plan}, owned by the studyplan module, which itself
 * depends on pro: read here as a plain table so the modules stay acyclic).
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CheckoutSignalsRepository {

	private final JdbcClient jdbc;

	/**
	 * Distinct members (not staff) with a CONFIRMED order that opened Pro or Max (any plan with time, the combo
	 * included; notebook-only and course orders left out) confirmed in [{@code from}, {@code to}).
	 */
	public long paidMembersBetween(Instant from, Instant to) {
		return jdbc.sql("""
				select count(distinct x.user_id)
				from payment_order x
				join app_user u on u.id = x.user_id
				join role ro on ro.id = u.role_id and ro.rank <= :memberRank
				where x.status = 'CONFIRMED' and x.confirmed_at >= :from and x.confirmed_at < :to
				  and ((x.notebook is null and x.course is null) or x.months > 0 or x.days > 0)
				""")
			.param("from", Rows.ts(from))
			.param("to", Rows.ts(to))
			.param("memberRank", OrderReminderRepository.MEMBER_RANK)
			.query(Long.class)
			.single();
	}

	/** The interview date of the member's prep plan, empty when they have none. */
	public Optional<LocalDate> interviewDate(long userId) {
		return jdbc.sql("select interview_date from study_plan where user_id = :user")
			.param("user", userId)
			.query(LocalDate.class)
			.optional();
	}

}
