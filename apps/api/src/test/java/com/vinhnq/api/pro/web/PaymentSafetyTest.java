package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.pro.domain.MemoCode;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.user.domain.AppUser;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Money safety of the bank feed (08/12/2026): money received always delivers what was paid for (late payments of
 * expired / replaced / cancelled orders), transfers no order can take land in the admin queue "Giao dịch chưa khớp",
 * and nothing is granted twice for one transfer.
 */
class PaymentSafetyTest extends ProSupport {

	private static final SecureRandom RANDOM = new SecureRandom();

	@Autowired
	PlatformTransactionManager transactions;

	@Autowired
	EntitlementRepository locks;

	@BeforeEach
	void promoOff() {
		jdbc.update("update pro_promo set active = false, plan_code = 'PRO_3M', price_vnd = 49000, cap = 100, ends_on = null, starts_on = null");
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_plan set price_vnd = 199000, months = 12, active = true where code = 'PRO_12M'");
	}

	@AfterEach
	void promoDefault() {
		jdbc.update("update pro_promo set active = true");
	}

	// --- A1 / A2: late payments ------------------------------------------------------------------------------

	/** Given an order that expired, when its exact amount arrives with its code, then it is confirmed and Pro granted. */
	@Test
	void givenExpiredOrder_whenPaidLate_thenConfirmedAndPro() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		jdbc.update("update payment_order set expires_at = now() - interval '1 hour' where code = ?", code);
		jdbc.update("update payment_order set status = 'EXPIRED' where code = ?", code);

		sepay(id(), 79000, "MBVCB " + code).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(orderStatus(code)).isEqualTo("CONFIRMED");
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(auditDetail(code)).contains("\"late\": \"EXPIRED\"");
	}

	/**
	 * Given a member who switched plan (the 3-month order was replaced by a 12-month one), when the bank app still pays
	 * the old QR, then the old order is confirmed (3 months); when the new one is paid too, then both stand and a
	 * "thanh toán trùng" alert is raised for the admin.
	 */
	@Test
	void givenPlanSwitched_whenOldQrPaid_thenOldOrderHonoured_andPayingBothFlagsDuplicate() throws Exception {
		AppUser member = existingUser();
		String old = read(order(member, "PRO_3M"), "$.code");
		String current = read(order(member, "PRO_12M"), "$.code");
		assertThat(orderStatus(old)).isEqualTo("CANCELLED");

		sepay(id(), 79000, old).andExpect(jsonPath("$.result").value("CONFIRMED"));
		assertThat(orderStatus(old)).isEqualTo("CONFIRMED");
		assertThat(orderStatus(current)).isEqualTo("PENDING");
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(alerts(member)).isZero();

		sepay(id(), 199000, current).andExpect(jsonPath("$.result").value("CONFIRMED"));
		assertThat(paymentGrants(member)).isEqualTo(2);
		assertThat(alerts(member)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select detail from pro_alert where user_id = ? and kind = 'DUPLICATE_PAY'",
				String.class, member.id()))
			.contains(old)
			.contains(current);
	}

	/** Given an order its member cancelled, when the money still arrives, then it is confirmed (money delivers). */
	@Test
	void givenCancelledOrder_whenPaid_thenConfirmed_butAdminConfirmButtonStillRefuses() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		postJson(member, "/api/pro/orders/" + code + "/cancel", "").andExpect(status().isOk());
		postJson(admin(), "/api/admin/pro/orders/" + code + "/confirm", bankRef(code))
			.andExpect(status().isConflict());

		sepay(id(), 79000, code).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(orderStatus(code)).isEqualTo("CONFIRMED");
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
	}

	// --- A3: wrong amount or memo ---------------------------------------------------------------------------

	/**
	 * Given transfers that cannot be matched (under, over, no code, unknown code), when they arrive, then nothing is
	 * granted and each lands once in the admin queue with its reason; a retry of the same webhook adds nothing.
	 */
	@Test
	void givenMismatchedTransfers_whenReceived_thenQueuedOnce_andNoPro() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		long under = id();
		long over = id();
		long none = id();
		long unknown = id();

		sepay(under, 70000, code).andExpect(jsonPath("$.result").value("UNMATCHED"));
		sepay(under, 70000, code).andExpect(jsonPath("$.result").value("DUPLICATE"));
		sepay(over, 80000, code).andExpect(jsonPath("$.result").value("UNMATCHED"));
		sepay(none, 79000, "chuyen tien pro").andExpect(jsonPath("$.result").value("UNMATCHED"));
		sepay(unknown, 79000, "SRZZZZZ").andExpect(jsonPath("$.result").value("UNMATCHED"));

		assertThat(orderStatus(code)).isEqualTo("PENDING");
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("MEMBER"));
		assertThat(transfer(under)).containsEntry("reason", "AMOUNT").containsEntry("order_code", code)
			.containsEntry("status", "OPEN");
		assertThat(transfer(over)).containsEntry("reason", "AMOUNT");
		assertThat(transfer(none)).containsEntry("reason", "NO_CODE").containsEntry("memo", "chuyen tien pro");
		assertThat(transfer(unknown)).containsEntry("reason", "UNKNOWN_CODE").containsEntry("order_code", "SRZZZZZ");
		assertThat(jdbc.queryForObject("select count(*) from bank_transfer where provider_ref = ?", Integer.class,
				"sepay:" + under))
			.isEqualTo(1);
	}

	/** Given a memo with the code in lower case, split by spaces or dashes, then it still matches its order. */
	@Test
	void givenCodeTypedLoosely_whenPaid_thenMatched() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		String loose = "ck " + code.substring(0, 2).toLowerCase() + " " + code.substring(2, 4).toLowerCase() + "-"
				+ code.substring(4).toLowerCase() + ". cam on";

		sepay(id(), 79000, loose).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(orderStatus(code)).isEqualTo("CONFIRMED");
	}

	/**
	 * Given an underpayment in the queue, when the admin matches it to the order, then the order is confirmed with that
	 * transfer's id and the row closes; handling another with a note closes it; acting twice is a 409.
	 */
	@Test
	void givenQueuedTransfers_whenAdminMatchesOrHandles_thenClosedAndAudited() throws Exception {
		AppUser member = existingUser();
		AppUser admin = admin();
		String code = read(order(member, "PRO_3M"), "$.code");
		long under = id();
		long stray = id();
		sepay(under, 75000, code);
		sepay(stray, 5000, "test");
		long underId = transferId(under);
		long strayId = transferId(stray);

		String queue = getAs(admin, "/api/admin/pro/transfers?size=1000").andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<Integer>>read(queue, "$.items[*].id")).contains((int) underId, (int) strayId);

		postJson(admin, "/api/admin/pro/transfers/" + underId + "/match", "{\"orderCode\":\"" + code.toLowerCase() + "\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("MATCHED"))
			.andExpect(jsonPath("$.matchedOrder").value(code));
		assertThat(orderStatus(code)).isEqualTo("CONFIRMED");
		assertThat(jdbc.queryForObject("select provider_ref from payment_order where code = ?", String.class, code))
			.isEqualTo("sepay:" + under);
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		postJson(admin, "/api/admin/pro/transfers/" + underId + "/match", "{\"orderCode\":\"" + code + "\"}")
			.andExpect(status().isConflict());

		postJson(admin, "/api/admin/pro/transfers/" + strayId + "/dismiss", "{\"note\":\"\"}")
			.andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/pro/transfers/" + strayId + "/match", "{\"orderCode\":\"" + code + "\"}")
			.andExpect(status().isConflict());
		postJson(admin, "/api/admin/pro/transfers/" + strayId + "/dismiss", "{\"note\":\"refunded\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("HANDLED"))
			.andExpect(jsonPath("$.note").value("refunded"));
		postJson(admin, "/api/admin/pro/transfers/" + strayId + "/dismiss", "{\"note\":\"again\"}")
			.andExpect(status().isConflict());

		String open = getAs(admin, "/api/admin/pro/transfers?size=1000").andReturn().getResponse().getContentAsString();
		assertThat(JsonPath.<List<Integer>>read(open, "$.items[*].id")).doesNotContain((int) underId, (int) strayId);
		assertThat(jdbc.queryForObject("select count(*) from audit_log where action in ('pro.transfer.match',"
				+ " 'pro.transfer.handle') and target in (?, ?)", Integer.class, "bank_transfer:" + underId,
				"bank_transfer:" + strayId))
			.isEqualTo(2);
		getAs(existingUser(), "/api/admin/pro/transfers").andExpect(status().isForbidden());
		getAs(admin, "/api/admin/pro/transfers?status=NOPE").andExpect(status().isBadRequest());
	}

	// --- A4: duplicate webhook, double payment --------------------------------------------------------------

	/**
	 * Given a paid order, when SePay retries the same transfer, then nothing changes; when a second transfer pays the
	 * same order again, then no second grant and the money is kept in the queue as ALREADY_PAID.
	 */
	@Test
	void givenPaidOrder_whenWebhookRetriedOrPaidTwice_thenOneGrant_andSecondMoneyQueued() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		long first = id();
		long second = id();

		sepay(first, 79000, code).andExpect(jsonPath("$.result").value("CONFIRMED"));
		sepay(first, 79000, code).andExpect(jsonPath("$.result").value("DUPLICATE"));
		sepay(second, 79000, code).andExpect(jsonPath("$.result").value("DUPLICATE"));
		sepay(second, 79000, code).andExpect(jsonPath("$.result").value("DUPLICATE"));

		assertThat(paymentGrants(member)).isEqualTo(1);
		assertThat(transfer(second)).containsEntry("reason", "ALREADY_PAID").containsEntry("order_code", code);
		assertThat(jdbc.queryForObject("select count(*) from bank_transfer where provider_ref = ?", Integer.class,
				"sepay:" + first))
			.isZero();
	}

	/**
	 * Given a transfer the bank feed delivers twice at the same moment, when both deliveries are handled, then one
	 * confirms the order, the other is a DUPLICATE, and nothing lands in the queue as a second payment.
	 */
	@Test
	void givenSameTransferDeliveredTwiceAtOnce_whenHandled_thenOneGrant_andNothingQueued() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		long transfer = id();

		List<String> results;
		try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
			List<Future<String>> calls = holdingMember(member, () -> {
				List<Future<String>> started = List.of(pool.submit(() -> read(sepay(transfer, 79000, code), "$.result")),
						pool.submit(() -> read(sepay(transfer, 79000, code), "$.result")));
				awaitBlocked(2);
				return started;
			});
			results = List.of(calls.get(0).get(30, TimeUnit.SECONDS), calls.get(1).get(30, TimeUnit.SECONDS));
		}

		assertThat(results).containsExactlyInAnyOrder("CONFIRMED", "DUPLICATE");
		assertThat(paymentGrants(member)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from bank_transfer where provider_ref = ?", Integer.class,
				"sepay:" + transfer))
			.isZero();
	}

	/**
	 * Given a member busy at checkout (their lock is held), when their transfer arrives, then the confirmation waits
	 * without holding the order row, so checkout can still replace that order: the two never deadlock.
	 */
	@Test
	void givenMemberAtCheckout_whenTransferArrives_thenConfirmWaitsWithoutHoldingTheOrder() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");

		try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
			Future<String> call = holdingMember(member, () -> {
				Future<String> started = pool.submit(() -> read(sepay(id(), 79000, code), "$.result"));
				awaitBlocked(1);
				assertThat(jdbc.queryForList("select code from payment_order where code = ? for update skip locked",
						String.class, code))
					.containsExactly(code);
				return started;
			});
			assertThat(call.get(30, TimeUnit.SECONDS)).isEqualTo("CONFIRMED");
		}
		assertThat(paymentGrants(member)).isEqualTo(1);
	}

	// --- orders whose price no longer applies -----------------------------------------------------------------

	/**
	 * Given a once-per-member voucher on an order replaced by another one, when both are paid, then the first is
	 * confirmed and the second waits in the queue with its reason and an alert; the admin can still match it.
	 */
	@Test
	void givenVoucherUsedByAPaidOrder_whenAnotherOrderWithItIsPaid_thenKeptForTheAdmin() throws Exception {
		AppUser member = existingUser();
		String voucher = "V" + id();
		jdbc.update("insert into pro_voucher (code, percent_off, per_user_limit) values (?, 50, 1)", voucher);
		String old = read(order(member, "PRO_3M", voucher), "$.code");
		String current = read(order(member, "PRO_12M", voucher), "$.code");
		long later = id();

		sepay(id(), amount(old), old).andExpect(jsonPath("$.result").value("CONFIRMED"));
		sepay(later, amount(current), current).andExpect(jsonPath("$.result").value("UNMATCHED"));
		sepay(later, amount(current), current).andExpect(jsonPath("$.result").value("DUPLICATE"));

		assertThat(orderStatus(current)).isEqualTo("PENDING");
		assertThat(paymentGrants(member)).isEqualTo(1);
		assertThat(transfer(later)).containsEntry("status", "OPEN")
			.containsEntry("order_code", current)
			.containsEntry("reason", "AMOUNT")
			.containsEntry("note", "VOUCHER_USED:" + voucher);
		assertThat(alerts(member)).isEqualTo(1);

		postJson(admin(), "/api/admin/pro/transfers/" + transferId(later) + "/match", "{\"orderCode\":\"" + current + "\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("MATCHED"));
		assertThat(orderStatus(current)).isEqualTo("CONFIRMED");
		assertThat(paymentGrants(member)).isEqualTo(2);
	}

	/** Given two orders priced with the same 7-day credit, when both are paid, then the second waits for the admin. */
	@Test
	void givenWeekCreditUsedByAPaidOrder_whenAnotherOrderWithItIsPaid_thenKeptForTheAdmin() throws Exception {
		AppUser member = existingUser();
		String week = MemoCode.generate(RANDOM);
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, days, status,
				                           created_at, expires_at, confirmed_at)
				values (?, ?, 'PRO_7D', 19000, 19000, 0, 7, 'CONFIRMED', now() - interval '2 days', now() - interval '1 day',
				        now() - interval '1 day')""", week, member.id());
		String first = read(order(member, "PRO_3M").andExpect(jsonPath("$.weekCredit").value(true)), "$.code");
		String second = read(order(member, "PRO_12M").andExpect(jsonPath("$.weekCredit").value(true)), "$.code");
		long later = id();

		sepay(id(), amount(first), first).andExpect(jsonPath("$.result").value("CONFIRMED"));
		sepay(later, amount(second), second).andExpect(jsonPath("$.result").value("UNMATCHED"));

		assertThat(orderStatus(second)).isEqualTo("PENDING");
		assertThat(transfer(later)).containsEntry("status", "OPEN").containsEntry("note", "CREDIT_USED:" + first);
		assertThat(alerts(member)).isEqualTo(1);
	}

	/** Given orders that expired 13 and 15 days ago, when paid, then the first activates and the second waits. */
	@Test
	void givenOrdersExpiredLongAgo_whenPaid_thenOnlyWithin14DaysTheyActivateByThemselves() throws Exception {
		AppUser recent = existingUser();
		AppUser old = existingUser();
		String recentCode = expired(recent, 13);
		String oldCode = expired(old, 15);
		long late = id();

		sepay(id(), 79000, recentCode).andExpect(jsonPath("$.result").value("CONFIRMED"));
		sepay(late, 79000, oldCode).andExpect(jsonPath("$.result").value("UNMATCHED"));

		getAs(recent, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(alerts(recent)).isZero();
		getAs(old, "/api/me").andExpect(jsonPath("$.tier").value("MEMBER"));
		assertThat(transfer(late)).containsEntry("status", "OPEN").containsEntry("note", "LATE:15");
		assertThat(alerts(old)).isEqualTo(1);

		// Handled with a note: the admin's words replace the reason.
		postJson(admin(), "/api/admin/pro/transfers/" + transferId(late) + "/dismiss", "{\"note\":\"refunded\"}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.note").value("refunded"));
	}

	// --- A5: already Pro ------------------------------------------------------------------------------------

	/** Given a member with Pro for 10 more days, when they buy 3 months, then Pro runs to 10 days + 3 months. */
	@Test
	void givenActivePro_whenBuyingMonths_thenExtendedFromCurrentEnd() throws Exception {
		AppUser member = existingUser();
		Instant end = Instant.now().plus(Duration.ofDays(10));
		grant(member, end);
		String code = read(order(member, "PRO_3M"), "$.code");

		sepay(id(), 79000, code).andExpect(jsonPath("$.result").value("CONFIRMED"));

		Instant after = Instant.parse(read(getAs(member, "/api/pro/status"), "$.entitlement.expiresAt"));
		assertThat(after).isAfter(end.plus(Duration.ofDays(88))).isBefore(end.plus(Duration.ofDays(93)));
	}

	// --- helpers --------------------------------------------------------------------------------------------

	/** Runs {@code work} while a transaction of this thread holds the member's entitlement lock (as checkout does). */
	private <T> T holdingMember(AppUser member, Callable<T> work) {
		return new TransactionTemplate(transactions).execute(t -> {
			locks.lockUser(member.id());
			try {
				return work.call();
			}
			catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
	}

	/** Waits until {@code sessions} other database sessions wait for a lock this transaction started. */
	private void awaitBlocked(int sessions) throws InterruptedException {
		Instant deadline = Instant.now().plusSeconds(20);
		while (jdbc.queryForObject("""
				with recursive blocked(pid) as (
				  select pg_backend_pid()
				  union
				  select l.pid from (select pid from pg_locks where not granted) l
				    join blocked b on b.pid = any(pg_blocking_pids(l.pid)))
				select count(*) - 1 from blocked
				""", Integer.class) < sessions) {
			assertThat(Instant.now()).as("%d sessions waiting for the member's lock", sessions).isBefore(deadline);
			Thread.sleep(20);
		}
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private ResultActions order(AppUser user, String plan, String voucher) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\",\"voucher\":\"" + voucher + "\"}");
	}

	private String expired(AppUser user, int daysAgo) throws Exception {
		String code = read(order(user, "PRO_3M"), "$.code");
		jdbc.update("update payment_order set status = 'EXPIRED', created_at = now() - make_interval(days => ?),"
				+ " expires_at = now() - make_interval(days => ?) - interval '1 minute' where code = ?", daysAgo + 1, daysAgo,
				code);
		return code;
	}

	private int amount(String code) {
		return jdbc.queryForObject("select amount_vnd from payment_order where code = ?", Integer.class, code);
	}

	private static long id() {
		return 1 + RANDOM.nextInt(1_999_999_999);
	}

	private ResultActions sepay(long id, int amount, String content) throws Exception {
		String body = "{\"id\":" + id + ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":" + json(content) + ",\"referenceCode\":\"FT" + id + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(status().isOk());
	}

	private String orderStatus(String code) {
		return jdbc.queryForObject("select status from payment_order where code = ?", String.class, code);
	}

	private Map<String, Object> transfer(long id) {
		return jdbc.queryForMap("select * from bank_transfer where provider_ref = ?", "sepay:" + id);
	}

	private long transferId(long id) {
		return jdbc.queryForObject("select id from bank_transfer where provider_ref = ?", Long.class, "sepay:" + id);
	}

	private int paymentGrants(AppUser user) {
		return jdbc.queryForObject("select count(*) from entitlement where user_id = ? and source = 'PAYMENT'",
				Integer.class, user.id());
	}

	private int alerts(AppUser user) {
		return jdbc.queryForObject("select count(*) from pro_alert where user_id = ? and kind = 'DUPLICATE_PAY'",
				Integer.class, user.id());
	}

	private String auditDetail(String code) {
		return jdbc.queryForObject("select detail::text from audit_log where action = 'pro.order.confirm' and target = ?",
				String.class, "payment_order:" + code);
	}

}
