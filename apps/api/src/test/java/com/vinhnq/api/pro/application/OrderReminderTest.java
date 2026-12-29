package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailProperties;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.pro.persistence.OrderReminderRepository;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * One reminder for unpaid orders whose QR was shown (20/12/2026: about an hour after the order was created). Every run
 * gets an explicit time (the test clock); orders and funnel
 * events are written with timestamps in 2030+, each test in its own month, so orders left by other tests never qualify.
 * Runs pass a provider allowance explicitly: the shared test database has sent far more than Resend's 100 a day.
 */
class OrderReminderTest extends IntegrationTestSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final long ROOM = 10_000;

	/** Each test gets its own month, so orders another test left open are never due in this test's runs. */
	private static final java.util.concurrent.atomic.AtomicInteger MONTHS = new java.util.concurrent.atomic.AtomicInteger();

	private final LocalDate day = LocalDate.of(2031, 3, 4).plusMonths(MONTHS.getAndIncrement());

	@Autowired
	OrderReminders reminders;

	@Autowired
	OrderReminderRepository repository;

	@Autowired
	MailAutomations automations;

	@Autowired
	MailProperties mailProperties;

	private Instant at(int plusDays, int hour, int minute) {
		return LocalDateTime.of(day.plusDays(plusDays), java.time.LocalTime.of(hour, minute)).atZone(VN).toInstant();
	}

	private int run(Instant now) {
		return reminders.run(now, ROOM);
	}

	@Test
	void givenTheScheduledEntryPoint_whenCalledFromTheScheduler_thenItOpensItsOwnTransaction() throws Exception {
		// run() calls run(Instant) on itself, which skips the proxy: without its own @Transactional the mail enqueue
		// (propagation MANDATORY) failed in production on 09/12/2026 for every due reminder.
		assertThat(OrderReminders.class.getMethod("run")
			.isAnnotationPresent(org.springframework.transaction.annotation.Transactional.class)).isTrue();
	}

	// --- schedule: one mail, 1 hour after the order was created --------------------------------------------

	@Test
	void givenUnpaidOrderCreated61MinAgoWithQrSeen_thenOneFollowUpWithPlanAndVoucherLink() {
		AppUser buyer = existingUser();
		Order order = order(buyer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		jdbc.update("update payment_order set voucher_code = 'RAMAT' where id = ?", order.id);
		funnel(buyer, "checkout_qr_shown", "pro_3m", at(0, 14, 1));

		assertThat(run(at(0, 14, 50))).as("less than an hour after the order").isZero();
		assertThat(run(at(0, 15, 1))).isEqualTo(1);
		assertThat(run(at(0, 15, 11))).as("already followed up").isZero();

		FakeMailConfiguration.SentMail mail = lastMailTo(buyer.email());
		assertThat(mailbox.sentTo(buyer.email())).hasSize(1);
		assertThat(mail.subject()).isEqualTo("Đơn " + order.code + " vẫn chờ thanh toán");
		assertThat(mail.html()).contains("Quay lại thanh toán")
			.contains("plan=PRO_3M")
			.contains("voucher=RAMAT")
			.contains("Pro mở ngay khi tiền về, thường dưới 1 phút.")
			.contains("contact@steelreed.com");
		assertThat(seqs(order)).containsExactly(1);
		snapshot("order-reminder.vi", mail);
	}

	@Test
	void givenQrNeverSeen_whenOrderIsDue_thenNoFollowUp() {
		AppUser buyer = existingUser();
		order(buyer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(buyer, "checkout_opened", "", at(0, 14, 0));
		assertThat(run(at(0, 15, 1))).isZero();
		deliverMail();
		assertThat(mailbox.sentTo(buyer.email())).isEmpty();
	}

	@Test
	void givenPaidSince_whenDue_thenNoFollowUp() {
		AppUser buyer = existingUser();
		Order open = qrOrder(buyer);
		Order paid = order(buyer, at(0, 14, 10), at(1, 14, 10), "EXPIRED");
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(0, 14, 40)),
				paid.id);
		assertThat(run(at(0, 15, 1))).isZero();
		assertThat(seqs(open)).isEmpty();
	}

	@Test
	void givenOrderAtLeast99k_whenDue_thenCheckoutLinkUsesPro3m() {
		AppUser buyer = existingUser();
		Order order = order(buyer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		jdbc.update(
				"update payment_order set plan_code = 'PRO_12M', amount_vnd = 199000, regular_vnd = 199000, months = 12 where id = ?",
				order.id);
		funnel(buyer, "checkout_qr_shown", "pro_12m", at(0, 14, 1));

		assertThat(run(at(0, 15, 1))).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(buyer.email());
		assertThat(mail.html()).contains("/me/pro/?plan=PRO_3M")
			.contains("Gói Pro 3 tháng là lựa chọn nhẹ hơn");
	}

	@Test
	void givenAlreadyReminded_whenDueAgain_thenNothing() {
		AppUser buyer = existingUser();
		Order order = qrOrder(buyer);
		assertThat(run(at(0, 15, 1))).isEqualTo(1);
		assertThat(run(at(1, 10, 0))).isZero();
		assertThat(seqs(order)).containsExactly(1);
		deliverMail();
		assertThat(mailbox.sentTo(buyer.email())).hasSize(1);
	}

	// --- skipped ----------------------------------------------------------------------------------------------

	@Test
	void givenOnlyAPageView_orIntentBeforeThisOrder_whenDue_thenNoReminder() {
		AppUser viewer = existingUser();
		order(viewer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(viewer, "checkout_opened", "", at(0, 14, 0));
		funnel(viewer, "checkout_left", "plan", at(0, 14, 0).plusSeconds(20));
		AppUser earlier = existingUser();
		funnel(earlier, "checkout_qr_shown", "pro_3m", at(0, 13, 0));
		order(earlier, at(0, 14, 0), at(1, 14, 0), "PENDING");

		assertThat(run(at(0, 15, 1))).isZero();
		assertThat(run(at(1, 10, 0))).isZero();
		deliverMail();
		assertThat(mailbox.sentTo(viewer.email())).isEmpty();
		assertThat(mailbox.sentTo(earlier.email())).isEmpty();
	}

	@Test
	void givenPaid_orOtherOrderPaid_orLivePaidPro_orCancelled_orExpired_orBlocked_orStaff_whenDue_thenSkipped() {
		AppUser paidThis = existingUser();
		Order paidOrder = qrOrder(paidThis);
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(0, 14, 30)),
				paidOrder.id);

		AppUser paidOther = existingUser();
		Order open = qrOrder(paidOther);
		Order paid = order(paidOther, at(0, 14, 10), at(1, 14, 10), "EXPIRED");
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(0, 14, 40)),
				paid.id);

		AppUser hasPro = existingUser();
		qrOrder(hasPro);
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'PAYMENT', ?, ?)",
				hasPro.id(), ts(at(-10, 0, 0)), ts(at(30, 0, 0)));

		AppUser cancelled = existingUser();
		order(cancelled, at(0, 14, 0), at(1, 14, 0), "CANCELLED");
		funnel(cancelled, "checkout_qr_shown", "pro_3m", at(0, 14, 1));

		AppUser expired = existingUser();
		order(expired, at(0, 14, 0), at(0, 15, 0), "PENDING");
		funnel(expired, "checkout_qr_shown", "pro_3m", at(0, 14, 1));

		AppUser blocked = existingUser();
		qrOrder(blocked);
		setStatus(blocked.id(), UserStatus.DISABLED);

		AppUser admin = existingUser(SystemRole.ADMIN);
		qrOrder(admin);
		AppUser owner = existingUser(SystemRole.OWNER);
		qrOrder(owner);

		assertThat(run(at(0, 15, 1))).isZero();
		assertThat(run(at(1, 10, 0))).isZero();
		assertThat(seqs(open)).isEmpty();
		deliverMail();
		for (AppUser user : List.of(paidThis, paidOther, hasPro, cancelled, expired, blocked, admin, owner)) {
			assertThat(mailbox.sentTo(user.email())).as(user.email()).isEmpty();
		}
	}

	@Test
	void givenReminderSent_whenTheMemberPaysAnotherOrder_thenNoSecondMail() {
		AppUser buyer = existingUser();
		Order order = qrOrder(buyer);
		assertThat(run(at(0, 15, 1))).isEqualTo(1);
		Order other = order(buyer, at(0, 16, 0), at(1, 16, 0), "EXPIRED");
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(0, 16, 5)),
				other.id);
		jdbc.update("update payment_order set status = 'EXPIRED' where id = ?", order.id);

		Order fresh = order(buyer, at(2, 14, 0), at(3, 14, 0), "PENDING");
		funnel(buyer, "checkout_qr_shown", "pro_3m", at(2, 14, 1));
		assertThat(run(at(2, 15, 1))).as("paid since blocks the open order").isZero();
		assertThat(seqs(order)).containsExactly(1);
		assertThat(seqs(fresh)).isEmpty();
	}

	@Test
	void givenAnotherOrderPaidJustBeforeThisOne_whenDue_thenNothing_butADayLaterReminded() {
		AppUser buyer = existingUser();
		Order paid = order(buyer, at(0, 13, 40), at(1, 13, 40), "EXPIRED");
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(0, 13, 59)),
				paid.id);
		Order open = qrOrder(buyer);
		assertThat(run(at(0, 15, 1))).isZero();
		assertThat(seqs(open)).isEmpty();
		jdbc.update("update payment_order set confirmed_at = ? where id = ?", ts(at(-2, 13, 59)), paid.id);
		assertThat(run(at(0, 15, 1))).isEqualTo(1);
	}

	@Test
	void givenAnAdminAlreadyNudgedTheOrder_whenDue_thenNoSecondMail() {
		Order open = qrOrder(existingUser());
		jdbc.update("update payment_order set nudged_at = ? where id = ?", ts(at(0, 14, 30)), open.id);
		assertThat(run(at(0, 15, 1))).isZero();
		assertThat(seqs(open)).isEmpty();
	}

	@Test
	void givenSwitchedOffOnTheEmailScreen_whenDue_thenNothing_andSwitchingOnStillSends() {
		AppUser buyer = existingUser();
		qrOrder(buyer);
		AppUser owner = existingUser(SystemRole.OWNER);
		automations.setEnabled(owner.id(), MailAutomation.ORDER_REMINDER, false);
		try {
			assertThat(run(at(0, 15, 1))).isZero();
		}
		finally {
			automations.setEnabled(owner.id(), MailAutomation.ORDER_REMINDER, true);
		}
		assertThat(run(at(0, 15, 11))).isEqualTo(1);
	}

	@Test
	void givenProviderAllowanceDownToTheReserve_whenDue_thenNothing_untilThereIsRoom() {
		AppUser buyer = existingUser();
		Order order = qrOrder(buyer);

		assertThat(reminders.run(at(0, 15, 1), OrderReminders.PROVIDER_RESERVE)).isZero();
		assertThat(seqs(order)).isEmpty();
		assertThat(reminders.run(at(0, 15, 11), OrderReminders.PROVIDER_RESERVE + 1)).isEqualTo(1);
	}

	@Test
	void givenACampaignUsedAllBulkMail_whenDue_thenTheReminderStillGoesOut() {
		AppUser buyer = existingUser();
		Order order = qrOrder(buyer);

		// What a campaign leaves of the provider's day: the headroom kept for account and payment mail.
		assertThat(reminders.run(at(0, 15, 1), mailProperties.providerHeadroom())).isEqualTo(1);
		assertThat(seqs(order)).containsExactly(1);
	}

	@Test
	void givenAReminderThisWeek_whenAnotherOrderIsDue_thenNothing_untilSevenDaysPassed() {
		AppUser buyer = existingUser();
		Order first = qrOrder(buyer);
		assertThat(run(at(0, 15, 1))).isEqualTo(1);
		jdbc.update("update payment_order set status = 'EXPIRED' where id = ?", first.id);

		Order second = order(buyer, at(2, 14, 0), at(3, 14, 0), "PENDING");
		funnel(buyer, "checkout_qr_shown", "pro_3m", at(2, 14, 1));
		assertThat(run(at(2, 15, 1))).as("one order per member per 7 days").isZero();
		assertThat(run(at(3, 10, 0))).as("one reminder only").isZero();
		assertThat(seqs(second)).isEmpty();
		jdbc.update("update payment_order set status = 'EXPIRED' where id = ?", second.id);

		Order third = order(buyer, at(8, 14, 0), at(9, 14, 0), "PENDING");
		funnel(buyer, "checkout_qr_shown", "pro_3m", at(8, 14, 1));
		assertThat(run(at(8, 15, 1))).isEqualTo(1);
		assertThat(seqs(third)).containsExactly(1);
	}

	/**
	 * Given members with live paid Pro, when a Max upgrade, a notebook or a combo with notebooks is due, then each is
	 * reminded (16/12/2026: a Max upgrade sat unreminded because the buyer had paid Pro); more Pro is still not, and a
	 * member with live paid Max gets no reminder about Max or Pro.
	 */
	@Test
	void givenLivePaidPro_whenMaxUpgradeNotebookOrComboIsDue_thenReminded_butMoreProOrAnythingUnderPaidMaxIsNot() {
		AppUser maxBuyer = paidMember("PRO");
		Order max = typedOrder(maxBuyer, "MAX_3M", "MAX", null, 3);
		AppUser notebookBuyer = paidMember("PRO");
		Order notebook = typedOrder(notebookBuyer, "NB_ALL", "PRO", "all", 0);
		AppUser comboBuyer = paidMember("PRO");
		Order combo = typedOrder(comboBuyer, "COMBO_3M_NB_ALL", "PRO", "all", 3);
		AppUser proRenewal = paidMember("PRO");
		Order renewal = typedOrder(proRenewal, "PRO_3M", "PRO", null, 3);
		AppUser hasMax = paidMember("MAX");
		Order underMaxPro = typedOrder(hasMax, "PRO_3M", "PRO", null, 3);
		AppUser hasMaxToo = paidMember("MAX");
		Order underMaxMax = typedOrder(hasMaxToo, "MAX_3M", "MAX", null, 3);

		assertThat(run(at(0, 15, 1))).isEqualTo(3);
		assertThat(seqs(max)).containsExactly(1);
		assertThat(seqs(notebook)).containsExactly(1);
		assertThat(seqs(combo)).containsExactly(1);
		assertThat(seqs(renewal)).isEmpty();
		assertThat(seqs(underMaxPro)).isEmpty();
		assertThat(seqs(underMaxMax)).isEmpty();
		deliverMail();
		assertThat(mailbox.sentTo(maxBuyer.email())).singleElement()
			.satisfies(mail -> assertThat(mail.text()).contains(max.code()).contains("Max"));
		assertThat(mailbox.sentTo(proRenewal.email())).isEmpty();
		assertThat(mailbox.sentTo(hasMax.email())).isEmpty();
		assertThat(mailbox.sentTo(hasMaxToo.email())).isEmpty();
	}

	@Test
	void givenReminderAboutAReplacedOrder_whenTheNewOrderIsDue_thenNoSecondMailForTheChain() {
		AppUser buyer = existingUser();
		Order first = qrOrder(buyer);
		assertThat(run(at(0, 15, 1))).isEqualTo(1);
		jdbc.update("update payment_order set status = 'CANCELLED', cancelled_at = ?, cancel_reason = 'replaced' where id = ?",
				ts(at(0, 16, 0)), first.id);

		Order second = order(buyer, at(0, 16, 0), at(1, 16, 0), "PENDING");
		funnel(buyer, "checkout_qr_shown", "nb_all", at(0, 16, 1));
		assertThat(run(at(0, 17, 5))).as("the new order gets its own single reminder").isEqualTo(1);
		assertThat(seqs(second)).containsExactly(1);
		assertThat(seqs(first)).containsExactly(1);
	}

	// --- quiet hours ------------------------------------------------------------------------------------------

	@Test
	void givenQrLateAtNight_whenNight_thenReminderOneAt0730() {
		AppUser buyer = existingUser();
		Order order = order(buyer, at(0, 21, 30), at(1, 21, 30), "PENDING");
		funnel(buyer, "checkout_qr_shown", "pro_3m", at(0, 21, 31));

		assertThat(run(at(0, 22, 40))).as("quiet hours").isZero();
		assertThat(run(at(1, 6, 0))).as("quiet hours").isZero();
		assertThat(run(at(1, 7, 30))).isEqualTo(1);
		assertThat(seqs(order)).containsExactly(1);
	}

	@Test
	void sendTimes_oneHourAfterTheOrder_outOfQuietHours() {
		assertThat(OrderReminders.firstAt(at(0, 14, 0), VN)).isEqualTo(at(0, 15, 0));
		assertThat(OrderReminders.firstAt(at(0, 21, 10), VN)).as("22:10 → 07:30").isEqualTo(at(1, 7, 30));
		assertThat(OrderReminders.firstAt(at(1, 2, 0), VN)).as("03:00 → 07:30").isEqualTo(at(1, 7, 30));
		assertThat(OrderReminders.deadline(at(0, 21, 55), VN)).as("grace counts waking hours")
			.isEqualTo(at(1, 8, 25));
		assertThat(OrderReminders.quiet(at(0, 22, 0), VN)).isTrue();
		assertThat(OrderReminders.quiet(at(0, 7, 30), VN)).isFalse();
	}

	// --- copy -------------------------------------------------------------------------------------------------

	@Test
	void givenAnEnglishMember_whenReminded_thenTheMailIsInEnglish() {
		AppUser buyer = existingUser();
		jdbc.update("update app_user set locale = 'en' where id = ?", buyer.id());
		Order order = qrOrder(buyer);

		assertThat(run(at(0, 15, 1))).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(buyer.email());
		assertThat(mail.subject()).isEqualTo("Order " + order.code + " is still waiting for payment");
		assertThat(mail.html()).contains("Back to checkout").contains("plan=PRO_3M")
			.contains("Pro opens as soon as the money arrives, usually within a minute.")
			.contains("contact@steelreed.com")
			.doesNotContain("Số tiền");
		snapshot("order-reminder.en", mail);
	}

	@Test
	void givenClaimedButMoneyNeverArrived_whenDue_thenReceiptCopy_notExpiryNorUnpaidWording() {
		AppUser buyer = existingUser();
		Order order = order(buyer, at(0, 14, 0), at(1, 14, 0), "PAID_CLAIMED");
		jdbc.update("update payment_order set claimed_at = ? where id = ?", ts(at(0, 14, 10)), order.id);

		assertThat(run(at(0, 15, 10))).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(buyer.email());
		assertThat(mail.subject()).isEqualTo("Đơn " + order.code + ": tụi mình chưa thấy tiền về");
		assertThat(mail.html()).contains("Tụi mình chưa thấy tiền về cho đơn " + order.code)
			.contains("plan=PRO_3M")
			.doesNotContain("tự huỷ");
		assertThat(variant(order)).isEqualTo("CLAIMED");
		snapshot("order-reminder-claimed.vi", mail);
	}

	// --- admin numbers ----------------------------------------------------------------------------------------

	@Test
	void givenRemindedOrders_whenOnePaidWithin24Hours_andOneLater_thenStatsCountOnlyTheFirst() {
		Instant from = at(0, 0, 0);
		Instant to = at(3, 0, 0);
		assertThat(repository.stats(from, to)).isEqualTo(new OrderReminderRepository.Stats(0, 0));

		AppUser quick = existingUser();
		Order quickOrder = qrOrder(quick);
		AppUser late = existingUser();
		Order lateOrder = qrOrder(late);
		assertThat(run(at(0, 15, 1))).isEqualTo(2);
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(0, 15, 30)),
				quickOrder.id);
		assertThat(run(at(1, 10, 0))).as("at most one reminder per order").isZero();
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(2, 12, 0)),
				lateOrder.id);

		assertThat(repository.stats(from, to)).isEqualTo(new OrderReminderRepository.Stats(2, 1));
	}

	// --- helpers ----------------------------------------------------------------------------------------------

	private record Order(long id, String code) {
	}

	/** A 24-hour order created at 14:00 whose QR was shown at 14:01. */
	private Order qrOrder(AppUser user) {
		Order order = order(user, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(user, "checkout_qr_shown", "pro_3m", at(0, 14, 1));
		return order;
	}

	private Order order(AppUser user, Instant createdAt, Instant expiresAt, String status) {
		String code = orderCode();
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				                           expires_at)
				values (?, ?, 'PRO_3M', 39000, 99000, 3, ?, ?, ?)""", code, user.id(), status, ts(createdAt),
				ts(expiresAt));
		return new Order(jdbc.queryForObject("select id from payment_order where code = ?", Long.class, code), code);
	}

	/** A member with live paid access of {@code plan} (PRO or MAX), bought ten days ago, 30 days left. */
	private AppUser paidMember(String plan) {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, plan, source, starts_at, expires_at) values (?, ?, 'PAYMENT', ?, ?)",
				user.id(), plan, ts(at(-10, 0, 0)), ts(at(30, 0, 0)));
		return user;
	}

	/** Like {@link #qrOrder} for a given plan, tier, notebook and months. */
	private Order typedOrder(AppUser user, String planCode, String tier, String notebook, int months) {
		Order order = qrOrder(user);
		jdbc.update("update payment_order set plan_code = ?, tier = ?, notebook = ?, months = ? where id = ?", planCode,
				tier, notebook, months, order.id);
		return order;
	}

	private void funnel(AppUser user, String event, String detail, Instant at) {
		jdbc.update("""
				insert into funnel_event (day, event, detail, subject, user_id, created_at) values (?, ?, ?, ?, ?, ?)
				on conflict do nothing""", java.sql.Date.valueOf(at.atZone(VN).toLocalDate()), event, detail,
				"u:" + user.id(), user.id(), ts(at));
	}

	private List<Integer> seqs(Order order) {
		return jdbc.queryForList("select seq from order_reminder where order_id = ? order by seq", Integer.class,
				order.id);
	}

	private String variant(Order order) {
		return jdbc.query("select variant from order_reminder where order_id = ? order by seq limit 1",
				rs -> rs.next() ? rs.getString(1) : null, order.id);
	}

	/** Written next to MailComposerTest's previews (gitignored) for the owner to open. */
	private static void snapshot(String name, FakeMailConfiguration.SentMail mail) {
		try {
			java.nio.file.Path dir = java.nio.file.Path.of("src/test/resources/mail-preview");
			java.nio.file.Files.createDirectories(dir);
			java.nio.file.Files.writeString(dir.resolve(name + ".html"), mail.html());
			java.nio.file.Files.writeString(dir.resolve(name + ".txt"), mail.text());
		}
		catch (java.io.IOException e) {
			throw new IllegalStateException(e);
		}
	}

	private static Timestamp ts(Instant at) {
		return Timestamp.from(at);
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
