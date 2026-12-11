package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.ZoneId;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;

/** Admin "Nhắc đơn" (10/12/2026): one transactional mail per PENDING order whose buyer copied the payment details. */
class OrderNudgeTest extends ProSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	/**
	 * Given a PENDING order, when an admin nudges it, then exactly one mail goes to the buyer with the plan, price and
	 * a button back to checkout, nudgedAt is set, an audit row is written and the marketing cap is untouched.
	 */
	@Test
	void givenPendingOrder_whenNudged_thenOneMail_auditRow_andNudgedAt() throws Exception {
		AppUser buyer = existingUser();
		String code = order(buyer, "PENDING", "PRO_3M", 39000);
		copied(buyer);

		postJson(admin(), "/api/admin/pro/orders/" + code.toLowerCase() + "/nudge", "")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.code").value(code))
			.andExpect(jsonPath("$.nudgedAt").isString());

		deliverMail();
		assertThat(mailbox.sentTo(buyer.email())).hasSize(1);
		FakeMailConfiguration.SentMail mail = mailbox.sentTo(buyer.email()).getFirst();
		assertThat(mail.subject()).isEqualTo("Đơn Pro 3 tháng của bạn chưa thanh toán xong");
		assertThat(mail.text()).contains("mình thấy bạn đã tạo đơn Pro 3 tháng (39.000 ₫) nhưng chưa chuyển khoản xong")
			.contains("bạn trả lời mail này để mình hỗ trợ ngay nha")
			.contains("Tiếp tục thanh toán")
			.contains("/me/pro/?plan=PRO_3M");
		boolean offer = !Instant.now().atZone(VN).toLocalDate().isAfter(java.time.LocalDate.of(2026, 12, 12));
		assertThat(mail.text().contains("Giá ưu đãi 39k cho gói 3 tháng còn tới 23h59 ngày 12/12.")).isEqualTo(offer);
		assertThat(jdbc.queryForObject("select nudged_at is not null from payment_order where code = ?",
				Boolean.class, code)).isTrue();
		assertThat(auditRows("pro.order.nudge", "payment_order:" + code)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class,
				buyer.id())).as("transactional: not counted against the marketing cap").isZero();
		assertThat(jdbc.queryForObject("select count(*) from mail_outbox where recipient = ? and campaign_id is not null",
				Integer.class, buyer.email())).as("not a bulk mail").isZero();
	}

	@Test
	void givenAlreadyNudged_whenNudgedAgain_then409_andNoSecondMail() throws Exception {
		AppUser buyer = existingUser();
		String code = order(buyer, "PENDING", "PRO_3M", 39000);
		copied(buyer);
		AppUser admin = admin();
		postJson(admin, "/api/admin/pro/orders/" + code + "/nudge", "").andExpect(status().isOk());
		postJson(admin, "/api/admin/pro/orders/" + code + "/nudge", "").andExpect(status().isConflict());
		deliverMail();
		assertThat(mailbox.sentTo(buyer.email())).hasSize(1);
		assertThat(auditRows("pro.order.nudge", "payment_order:" + code)).isEqualTo(1);
	}

	@Test
	void givenOrderNotPending_whenNudged_then409_andNoMail() throws Exception {
		AppUser admin = admin();
		for (String status : new String[] { "PAID_CLAIMED", "CONFIRMED", "CANCELLED", "EXPIRED" }) {
			AppUser buyer = existingUser();
			String code = order(buyer, status, "PRO_3M", 39000);
			copied(buyer);
			postJson(admin, "/api/admin/pro/orders/" + code + "/nudge", "").andExpect(status().isConflict());
			deliverMail();
			assertThat(mailbox.sentTo(buyer.email())).as(status).isEmpty();
			assertThat(jdbc.queryForObject("select nudged_at from payment_order where code = ?", Instant.class, code))
				.isNull();
		}
		postJson(admin, "/api/admin/pro/orders/SRZZZZZ/nudge", "").andExpect(status().isNotFound());
	}

	@Test
	void givenMemberOrEditor_whenNudging_thenForbidden_andNothingSent() throws Exception {
		AppUser buyer = existingUser();
		String code = order(buyer, "PENDING", "PRO_3M", 39000);
		copied(buyer);
		for (SystemRole role : new SystemRole[] { SystemRole.MEMBER, SystemRole.EDITOR }) {
			postJson(existingUser(role), "/api/admin/pro/orders/" + code + "/nudge", "")
				.andExpect(status().isForbidden());
		}
		deliverMail();
		assertThat(mailbox.sentTo(buyer.email())).isEmpty();
		assertThat(jdbc.queryForObject("select nudged_at from payment_order where code = ?", Instant.class, code))
			.isNull();
	}

	@Test
	void givenOtherPlan_orEnglishBuyer_whenNudged_thenNoOfferLine_andLocalizedCopy() throws Exception {
		AppUser buyer = existingUser();
		jdbc.update("update app_user set locale = 'en' where id = ?", buyer.id());
		String code = order(buyer, "PENDING", "PRO_12M", 199000);
		copied(buyer);
		postJson(admin(), "/api/admin/pro/orders/" + code + "/nudge", "").andExpect(status().isOk());
		FakeMailConfiguration.SentMail mail = lastMailTo(buyer.email());
		assertThat(mail.subject()).endsWith("order isn't paid yet");
		assertThat(mail.text()).contains("(199,000 VND)").contains("Continue to payment")
			.contains("/en/me/pro/?plan=PRO_12M")
			.doesNotContain("39k");
	}

	/**
	 * Given a PENDING order whose buyer only opened checkout, or also saw the QR, when an admin nudges it, then 409
	 * no_intent, no mail and nudgedAt stays null; once the buyer copied the memo the same order can be nudged.
	 */
	@Test
	void givenBuyerOnlyOpenedOrSawQr_whenNudged_then409NoIntent_andNoMail() throws Exception {
		AppUser admin = admin();
		AppUser opened = existingUser();
		String openedCode = order(opened, "PENDING", "PRO_3M", 39000);
		AppUser sawQr = existingUser();
		String qrCode = order(sawQr, "PENDING", "PRO_3M", 39000);
		funnel(sawQr, "checkout_qr_shown", "pro_3m");
		funnel(sawQr, "checkout_left", "qr");

		for (String code : new String[] { openedCode, qrCode }) {
			postJson(admin, "/api/admin/pro/orders/" + code + "/nudge", "")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("no_intent"));
			assertThat(jdbc.queryForObject("select nudged_at from payment_order where code = ?", Instant.class, code))
				.isNull();
		}
		deliverMail();
		assertThat(mailbox.sentTo(opened.email())).isEmpty();
		assertThat(mailbox.sentTo(sawQr.email())).isEmpty();

		funnel(sawQr, "checkout_copied", "memo");
		postJson(admin, "/api/admin/pro/orders/" + qrCode + "/nudge", "").andExpect(status().isOk())
			.andExpect(jsonPath("$.intentStage").value("COPIED"));
	}

	/** The buyer copied the transfer memo just now (a checkout funnel event, as the browser reports it). */
	private void copied(AppUser user) {
		funnel(user, "checkout_copied", "memo");
	}

	private void funnel(AppUser user, String event, String detail) {
		jdbc.update("""
				insert into funnel_event (day, event, detail, subject, user_id, created_at)
				values (cast((now() at time zone 'Asia/Ho_Chi_Minh') as date), ?, ?, ?, ?, clock_timestamp())""", event,
				detail, "u:" + user.id(), user.id());
	}

	private String order(AppUser user, String status, String plan, int amount) {
		String code = orderCode();
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				                           expires_at)
				values (?, ?, ?, ?, ?, 3, ?, now(), now() + interval '1 day')""", code, user.id(), plan, amount, amount,
				status);
		return code;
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
