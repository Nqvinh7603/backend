package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.pro.persistence.CheckoutSignalsRepository;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Checkout hints (13/12/2026): "N người đã mở Pro tuần này" (real confirmed orders, distinct members, hidden below 3)
 * and the "Hợp cho buổi phỏng vấn sắp tới" badge on the 7-day plan (prep plan interview within 10 days). Counted
 * orders are dated in 2040 so orders other tests confirm "now" stay out of the window under test.
 */
class CheckoutSignalsTest extends IntegrationTestSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final Instant FROM = Instant.parse("2040-05-01T00:00:00Z");

	private static final Instant TO = FROM.plus(Duration.ofDays(7));

	@Autowired
	CheckoutSignalsRepository repository;

	@Autowired
	CheckoutSignals signals;

	// --- social proof -----------------------------------------------------------------------------------------

	@Test
	void givenPaidOrdersInAndAroundTheWindow_whenCounted_thenDistinctNonStaffMembersWithProInTheWindowOnly() {
		// Given two paying members (one paid twice), a notebook-only buyer, a staff test order, an unpaid order and
		// payments just outside the window
		AppUser twice = existingUser();
		paid(twice, FROM.plus(Duration.ofHours(1)), null);
		paid(twice, FROM.plus(Duration.ofDays(2)), null);
		AppUser once = existingUser();
		paid(once, TO.minusSeconds(1), null);
		AppUser notebookOnly = existingUser();
		paid(notebookOnly, FROM.plus(Duration.ofDays(1)), "all");
		AppUser staff = existingUser(SystemRole.ADMIN);
		paid(staff, FROM.plus(Duration.ofDays(1)), null);
		AppUser before = existingUser();
		paid(before, FROM.minusSeconds(1), null);
		AppUser after = existingUser();
		paid(after, TO, null);

		// When counted over the window, then 2
		assertThat(repository.paidMembersBetween(FROM, TO)).isEqualTo(2);
	}

	@Test
	void givenFewerThanThree_whenShown_thenHidden_andThreeOrMoreShowTheRealNumber() {
		assertThat(CheckoutSignals.shown(0)).isNull();
		assertThat(CheckoutSignals.shown(2)).isNull();
		assertThat(CheckoutSignals.shown(3)).isEqualTo(3);
		assertThat(CheckoutSignals.shown(41)).isEqualTo(41);
	}

	@Test
	void givenTheLiveCount_whenAsked_thenItIsTheLastSevenDaysCount_cachedUntilForgotten() {
		signals.forget();
		Instant now = Instant.now();
		long count = repository.paidMembersBetween(now.minus(CheckoutSignals.WINDOW), now.plusSeconds(1));
		assertThat(signals.paidThisWeek()).isEqualTo(CheckoutSignals.shown(count));

		// A new payment does not move the cached number within 10 minutes.
		Integer cached = signals.paidThisWeek();
		for (int i = 0; i < 3; i++) {
			paid(existingUser(), Instant.now(), null);
		}
		assertThat(signals.paidThisWeek()).isEqualTo(cached);
		signals.forget();
		assertThat(signals.paidThisWeek()).isNotNull().isGreaterThanOrEqualTo(3);
	}

	// --- PRO_7D badge -----------------------------------------------------------------------------------------

	@Test
	void interviewSoonMeansTodayThroughTenDaysAhead() {
		LocalDate today = LocalDate.of(2026, 12, 13);
		assertThat(CheckoutSignals.soon(today, today)).isTrue();
		assertThat(CheckoutSignals.soon(today.plusDays(10), today)).isTrue();
		assertThat(CheckoutSignals.soon(today.plusDays(11), today)).isFalse();
		assertThat(CheckoutSignals.soon(today.minusDays(1), today)).as("interview already passed").isFalse();
	}

	@Test
	void givenAPrepPlanWithAnInterviewIn5Days_whenCheckoutLoads_thenInterviewSoon_andNoOrderIsCreated() throws Exception {
		// Given a member whose prep plan has the interview in 5 days, and one without a plan
		AppUser soon = existingUser();
		studyPlan(soon, 5);
		AppUser later = existingUser();
		studyPlan(later, 20);
		AppUser none = existingUser();

		// When checkout reads its status
		mvc.perform(get("/api/pro/status").with(signedInAs(soon)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.interviewSoon").value(true));
		mvc.perform(get("/api/pro/status").with(signedInAs(later))).andExpect(jsonPath("$.interviewSoon").value(false));
		mvc.perform(get("/api/pro/status").with(signedInAs(none))).andExpect(jsonPath("$.interviewSoon").value(false));

		// Then reading never creates an order (#326: orders only come from the member's own POST)
		for (AppUser user : java.util.List.of(soon, later, none)) {
			assertThat(jdbc.queryForObject("select count(*) from payment_order where user_id = ?", Integer.class,
					user.id())).isZero();
		}
	}

	// --- helpers ----------------------------------------------------------------------------------------------

	private void paid(AppUser user, Instant confirmedAt, String notebook) {
		int months = notebook == null ? 3 : 0;
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				                           expires_at, confirmed_at, notebook)
				values (?, ?, 'PRO_3M', 39000, 99000, ?, 'CONFIRMED', ?, ?, ?, ?)""", orderCode(), user.id(), months,
				Timestamp.from(confirmedAt.minusSeconds(600)), Timestamp.from(confirmedAt.plus(Duration.ofDays(1))),
				Timestamp.from(confirmedAt), notebook);
	}

	private void studyPlan(AppUser user, int daysAhead) {
		LocalDate today = LocalDate.now(VN);
		jdbc.update("""
				insert into study_plan (user_id, interview_date, start_date, target_level) values (?, ?, ?, 'middle')""",
				user.id(), java.sql.Date.valueOf(today.plusDays(daysAhead)), java.sql.Date.valueOf(today));
	}

	private static String orderCode() {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int index = 0; index < 5; index++) {
			code.append(alphabet.charAt(ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		return code.toString();
	}

}
