package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Reminder for unpaid Pro orders (08/12/2026). Every run gets an explicit time (the test clock); orders and funnel
 * events are written with timestamps in 2030, so orders left by other tests (expired long before) never qualify.
 */
class OrderReminderTest extends IntegrationTestSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	/** Each test gets its own month, so orders another test left open are never due in this test's runs. */
	private static final java.util.concurrent.atomic.AtomicInteger MONTHS = new java.util.concurrent.atomic.AtomicInteger();

	private final LocalDate day = LocalDate.of(2030, 3, 4).plusMonths(MONTHS.getAndIncrement());

	@Autowired
	OrderReminders reminders;

	@Autowired
	MailAutomations automations;

	private Instant at(int plusDays, int hour, int minute) {
		return LocalDateTime.of(day.plusDays(plusDays), java.time.LocalTime.of(hour, minute)).atZone(VN).toInstant();
	}

	// --- eligible ---------------------------------------------------------------------------------------------

	@Test
	void givenTheScheduledEntryPoint_whenCalledFromTheScheduler_thenItOpensItsOwnTransaction() throws Exception {
		// run() calls run(Instant) on itself, which skips the proxy: without its own @Transactional the mail enqueue
		// (propagation MANDATORY) failed in production on 09/12/2026 for every due reminder.
		assertThat(OrderReminders.class.getMethod("run")
			.isAnnotationPresent(org.springframework.transaction.annotation.Transactional.class)).isTrue();
	}

	@Test
	void givenCopiedMemo_whenThreeHoursLeft_thenOneReminderWithPlanAmountMemoAndButton_andRunsAgainSendNothing() {
		AppUser buyer = existingUser();
		Order order = order(buyer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(buyer, "checkout_copied", "memo", at(0, 14, 5));

		assertThat(reminders.run(at(1, 10, 50))).as("more than 3 hours left").isZero();
		assertThat(reminders.run(at(1, 11, 0))).isEqualTo(1);
		assertThat(reminders.run(at(1, 11, 10))).as("idempotent: one per order").isZero();
		assertThat(reminders.run(at(1, 11, 20))).isZero();

		FakeMailConfiguration.SentMail mail = lastMailTo(buyer.email());
		assertThat(mailbox.sentTo(buyer.email())).hasSize(1);
		assertThat(mail.subject()).isEqualTo("Đơn Pro " + order.code + " sẽ hết hạn lúc 14:00 "
				+ day.plusDays(1).format(java.time.format.DateTimeFormatter.ofPattern("dd/MM")));
		assertThat(mail.html()).contains("Gói: Pro 3 tháng")
			.contains("Số tiền: 39.000 VND")
			.contains("Nội dung chuyển khoản: " + order.code)
			.contains("Mở lại mã QR")
			.contains("/me/pro/")
			.contains("Nếu đổi ý, bạn không cần làm gì, đơn sẽ tự huỷ.");
		assertThat(variant(order)).isEqualTo("PENDING");
		snapshot("order-reminder.vi", mail);
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class,
				buyer.id())).as("transactional: leaves the marketing cap alone").isZero();
	}

	@Test
	void givenQrOnScreenAtLeast30Seconds_orCheckoutLeftAtCopied_whenDue_thenReminded() {
		AppUser stayed = existingUser();
		order(stayed, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(stayed, "checkout_qr_shown", "pro_3m", at(0, 14, 1));
		funnel(stayed, "checkout_left", "qr", at(0, 14, 1).plusSeconds(45));
		AppUser leftCopied = existingUser();
		order(leftCopied, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(leftCopied, "checkout_left", "copied", at(0, 14, 3));

		assertThat(reminders.run(at(1, 11, 0))).isEqualTo(2);
		lastMailTo(stayed.email());
		lastMailTo(leftCopied.email());
	}

	// --- ineligible -------------------------------------------------------------------------------------------

	@Test
	void givenOnlyAPageView_orQrForLessThan30Seconds_orIntentBeforeThisOrder_whenDue_thenNoReminder() {
		AppUser viewer = existingUser();
		order(viewer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(viewer, "checkout_opened", "", at(0, 14, 0));
		funnel(viewer, "checkout_left", "plan", at(0, 14, 0).plusSeconds(20));
		AppUser glanced = existingUser();
		order(glanced, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(glanced, "checkout_qr_shown", "pro_3m", at(0, 14, 1));
		funnel(glanced, "checkout_left", "qr", at(0, 14, 1).plusSeconds(10));
		AppUser earlier = existingUser();
		funnel(earlier, "checkout_copied", "memo", at(0, 13, 0));
		order(earlier, at(0, 14, 0), at(1, 14, 0), "PENDING");

		assertThat(reminders.run(at(1, 11, 0))).isZero();
		deliverMail();
		assertThat(mailbox.sentTo(viewer.email())).isEmpty();
		assertThat(mailbox.sentTo(glanced.email())).isEmpty();
		assertThat(mailbox.sentTo(earlier.email())).isEmpty();
	}

	@Test
	void givenPaidMeanwhile_orLivePaidPro_orCancelledOrder_orBlockedUser_orDeletedAccount_whenDue_thenSkipped() {
		AppUser paidOther = existingUser();
		Order open = order(paidOther, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(paidOther, "checkout_copied", "memo", at(0, 14, 5));
		Order paid = order(paidOther, at(0, 15, 0), at(1, 15, 0), "EXPIRED");
		jdbc.update("update payment_order set status = 'CONFIRMED', confirmed_at = ? where id = ?", ts(at(0, 16, 0)),
				paid.id);

		AppUser hasPro = existingUser();
		order(hasPro, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(hasPro, "checkout_copied", "memo", at(0, 14, 5));
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'PAYMENT', ?, ?)",
				hasPro.id(), ts(at(-10, 0, 0)), ts(at(30, 0, 0)));

		AppUser cancelled = existingUser();
		order(cancelled, at(0, 14, 0), at(1, 14, 0), "CANCELLED");
		funnel(cancelled, "checkout_copied", "memo", at(0, 14, 5));

		AppUser blocked = existingUser();
		order(blocked, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(blocked, "checkout_copied", "memo", at(0, 14, 5));
		setStatus(blocked.id(), UserStatus.DISABLED);

		assertThat(reminders.run(at(1, 11, 0))).isZero();
		assertThat(variant(open)).isNull();
		deliverMail();
		for (AppUser user : java.util.List.of(paidOther, hasPro, cancelled, blocked)) {
			assertThat(mailbox.sentTo(user.email())).isEmpty();
		}
	}

	@Test
	void givenIntentLessThanAnHourOld_orRunLateByMoreThanAnHour_whenRunning_thenSkipped() {
		AppUser fresh = existingUser();
		order(fresh, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(fresh, "checkout_copied", "memo", at(1, 10, 40));
		assertThat(reminders.run(at(1, 11, 0))).as("copied 20 minutes ago").isZero();
		assertThat(reminders.run(at(1, 11, 40))).as("an hour after the copy, still in the window").isEqualTo(1);

		AppUser late = existingUser();
		order(late, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(late, "checkout_copied", "memo", at(0, 14, 5));
		assertThat(reminders.run(at(1, 12, 10))).as("send time 11:00, grace one hour").isZero();
	}

	@Test
	void givenSwitchedOffOnTheEmailScreen_whenDue_thenNothing_andSwitchingOnStillSends() {
		AppUser buyer = existingUser();
		order(buyer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(buyer, "checkout_copied", "memo", at(0, 14, 5));
		AppUser owner = existingUser(SystemRole.OWNER);
		automations.setEnabled(owner.id(), MailAutomation.ORDER_REMINDER, false);
		try {
			assertThat(reminders.run(at(1, 11, 0))).isZero();
		}
		finally {
			automations.setEnabled(owner.id(), MailAutomation.ORDER_REMINDER, true);
		}
		assertThat(reminders.run(at(1, 11, 10))).isEqualTo(1);
	}

	// --- timing -----------------------------------------------------------------------------------------------

	@Test
	void givenSendTimeInQuietHours_whenNightAndMorning_thenSentAt0730_onlyIfStillValid() {
		AppUser morning = existingUser();
		Order valid = order(morning, at(0, 9, 0), at(1, 9, 0), "PENDING"); // 3 hours before = 06:00 → 07:30
		funnel(morning, "checkout_copied", "amount", at(0, 9, 5));
		AppUser night = existingUser();
		order(night, at(0, 4, 0), at(1, 4, 0), "PENDING"); // 01:00 → 07:30 is past expiry → skipped
		funnel(night, "checkout_copied", "amount", at(0, 4, 5));

		assertThat(reminders.run(at(1, 1, 0))).as("quiet hours").isZero();
		assertThat(reminders.run(at(1, 6, 0))).as("quiet hours").isZero();
		assertThat(reminders.run(at(1, 7, 30))).isEqualTo(1);
		assertThat(variant(valid)).isEqualTo("PENDING");
		deliverMail();
		assertThat(mailbox.sentTo(night.email())).isEmpty();
	}

	@Test
	void sendTimeIsThreeHoursBeforeExpiry_neverInTheFirstHour_andQuietHoursMoveItTo0730() {
		assertThat(OrderReminders.sendAt(at(0, 14, 0), at(1, 14, 0), VN)).contains(at(1, 11, 0));
		assertThat(OrderReminders.sendAt(at(0, 10, 0), at(0, 13, 0), VN)).as("short validity: 1 hour after creation")
			.contains(at(0, 11, 0));
		assertThat(OrderReminders.sendAt(at(0, 10, 0), at(0, 10, 50), VN)).as("expires within the first hour").isEmpty();
		assertThat(OrderReminders.sendAt(at(0, 9, 0), at(1, 9, 0), VN)).contains(at(1, 7, 30));
		assertThat(OrderReminders.sendAt(at(0, 2, 0), at(1, 2, 0), VN)).as("23:00 → next 07:30, expired by then")
			.isEmpty();
		assertThat(OrderReminders.sendAt(at(0, 2, 0), at(1, 10, 0), VN)).as("07:00 → 07:30").contains(at(1, 7, 30));
		assertThat(OrderReminders.sendAt(at(0, 21, 30), at(1, 10, 0), VN)).as("22:30 (1 hour after creation) → 07:30")
			.contains(at(1, 7, 30));
		assertThat(OrderReminders.deadline(at(0, 11, 0), VN)).isEqualTo(at(0, 12, 0));
		assertThat(OrderReminders.deadline(at(0, 21, 55), VN)).as("grace counts waking hours")
			.isEqualTo(at(1, 8, 25));
		assertThat(OrderReminders.quiet(at(0, 22, 0), VN)).isTrue();
		assertThat(OrderReminders.quiet(at(0, 7, 29), VN)).isTrue();
		assertThat(OrderReminders.quiet(at(0, 7, 30), VN)).isFalse();
		assertThat(OrderReminders.quiet(at(0, 21, 59), VN)).isFalse();
	}

	// --- dedupe per user --------------------------------------------------------------------------------------

	@Test
	void givenAReminderThisWeek_whenAnotherOrderIsDue_thenNoSecondReminder_untilSevenDaysPassed() {
		AppUser buyer = existingUser();
		Order first = order(buyer, at(0, 14, 0), at(1, 14, 0), "PENDING");
		funnel(buyer, "checkout_copied", "memo", at(0, 14, 5));
		assertThat(reminders.run(at(1, 11, 0))).isEqualTo(1);
		jdbc.update("update payment_order set status = 'EXPIRED' where id = ?", first.id);

		Order second = order(buyer, at(2, 14, 0), at(3, 14, 0), "PENDING");
		funnel(buyer, "checkout_copied", "memo", at(2, 14, 5));
		assertThat(reminders.run(at(3, 11, 0))).as("one per member per 7 days").isZero();
		assertThat(variant(second)).isNull();
		jdbc.update("update payment_order set status = 'EXPIRED' where id = ?", second.id);

		Order third = order(buyer, at(8, 14, 0), at(9, 14, 0), "PENDING");
		funnel(buyer, "checkout_copied", "memo", at(8, 14, 5));
		assertThat(reminders.run(at(9, 11, 0))).isEqualTo(1);
		assertThat(variant(third)).isEqualTo("PENDING");
	}

	// --- claimed ----------------------------------------------------------------------------------------------

	@Test
	void givenClaimedButMoneyNeverArrived_whenDue_thenReceiptCopy_notExpiryNorUnpaidWording() {
		AppUser buyer = existingUser();
		Order order = order(buyer, at(0, 14, 0), at(1, 14, 0), "PAID_CLAIMED");
		jdbc.update("update payment_order set claimed_at = ? where id = ?", ts(at(0, 14, 10)), order.id);

		assertThat(reminders.run(at(1, 11, 0))).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(buyer.email());
		assertThat(mail.subject()).isEqualTo("Đơn Pro " + order.code + ": tụi mình chưa thấy tiền về");
		assertThat(mail.html()).contains("Tụi mình chưa thấy tiền về cho đơn " + order.code
				+ ". Nếu bạn đã chuyển, trả lời email này kèm ảnh giao dịch, tụi mình kiểm tra trong ngày.")
			.contains("Nội dung chuyển khoản: " + order.code)
			.doesNotContain("chưa trả tiền")
			.doesNotContain("tự huỷ");
		assertThat(variant(order)).isEqualTo("CLAIMED");
		snapshot("order-reminder-claimed.vi", mail);
	}

	// --- helpers ----------------------------------------------------------------------------------------------

	private record Order(long id, String code) {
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

	private void funnel(AppUser user, String event, String detail, Instant at) {
		jdbc.update("""
				insert into funnel_event (day, event, detail, subject, user_id, created_at) values (?, ?, ?, ?, ?, ?)
				on conflict do nothing""", java.sql.Date.valueOf(at.atZone(VN).toLocalDate()), event, detail,
				"u:" + user.id(), user.id(), ts(at));
	}

	private String variant(Order order) {
		return jdbc.query("select variant from order_reminder where order_id = ?",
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
