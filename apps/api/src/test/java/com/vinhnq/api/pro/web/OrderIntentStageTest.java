package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Intent stage of an admin order row (11/12/2026): checkout creates the order as soon as /me/pro opens, so the admin
 * table shows how far the buyer got (OPENED / QR / COPIED / CLAIMED), derived from the buyer's checkout funnel events
 * within the order's lifetime, and "Đang chờ" counts only buyers who copied the transfer details.
 */
class OrderIntentStageTest extends ProSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	/** Yesterday 12:00 Vietnam time: far from midnight, so one replacement chain stays on one Vietnam day. */
	private static final Instant BASE = LocalDate.now(VN).minusDays(1).atTime(12, 0).atZone(VN).toInstant();

	private AppUser admin;

	private String tag;

	@BeforeEach
	void setUp() {
		admin = admin();
		tag = "intent" + UUID.randomUUID().toString().substring(0, 8);
	}

	/**
	 * Given buyers who stopped at different checkout steps, when the admin lists orders, then each order reads its
	 * furthest step: only opened, saw the QR, copied a payment field (or left after copying), claimed the transfer.
	 */
	@Test
	void givenBuyersAtEachStep_whenListing_thenIntentStageIsTheFurthestStep() throws Exception {
		AppUser opened = tagged("opened");
		long openedOrder = order(opened, "PENDING", BASE);
		funnel(opened, "checkout_opened", "pro_3m", BASE.minusSeconds(1));

		AppUser sawQr = tagged("qr");
		long qrOrder = order(sawQr, "PENDING", BASE);
		funnel(sawQr, "checkout_opened", "pro_3m", BASE.minusSeconds(1));
		funnel(sawQr, "checkout_qr_shown", "pro_3m", BASE.plusSeconds(5));
		funnel(sawQr, "checkout_left", "qr", BASE.plusSeconds(90));

		AppUser copied = tagged("copied");
		long copiedOrder = order(copied, "PENDING", BASE);
		funnel(copied, "checkout_qr_shown", "pro_3m", BASE.plusSeconds(5));
		funnel(copied, "checkout_copied", "amount", BASE.plusSeconds(10));

		AppUser leftCopied = tagged("left");
		long leftOrder = order(leftCopied, "PENDING", BASE);
		funnel(leftCopied, "checkout_left", "copied", BASE.plusSeconds(20));

		AppUser claimed = tagged("claimed");
		long claimedOrder = order(claimed, "PAID_CLAIMED", BASE);
		jdbc.update("update payment_order set claimed_at = ? where id = ?", Timestamp.from(BASE.plusSeconds(60)),
				claimedOrder);

		Map<Long, String> stages = stages(inbox("q=" + tag + "&noise=true"));
		assertThat(stages).containsEntry(openedOrder, "OPENED")
			.containsEntry(qrOrder, "QR")
			.containsEntry(copiedOrder, "COPIED")
			.containsEntry(leftOrder, "COPIED")
			.containsEntry(claimedOrder, "CLAIMED");
	}

	/**
	 * Given a buyer who copied the memo for an earlier order that expired, when a later order of the same day is
	 * listed, then the copy belongs to the earlier order only: the later one reads OPENED.
	 */
	@Test
	void givenCopyOnAnEarlierExpiredOrder_whenListing_thenItDoesNotCountForTheNextOrder() throws Exception {
		AppUser buyer = tagged("again");
		long earlier = order(buyer, "EXPIRED", BASE.minusSeconds(7200));
		jdbc.update("update payment_order set expires_at = ? where id = ?", Timestamp.from(BASE.minusSeconds(3600)),
				earlier);
		funnel(buyer, "checkout_copied", "memo", BASE.minusSeconds(5000));
		long later = order(buyer, "PENDING", BASE);

		Map<Long, String> stages = stages(inbox("q=" + tag + "&noise=true"));
		assertThat(stages).containsEntry(earlier, "COPIED").containsEntry(later, "OPENED");
	}

	/**
	 * Given a buyer who saw the QR and then switched plan (the first order replaced, the QR event not written again
	 * that day), when the new order is listed, then it still reads QR: the window starts at the replacement chain.
	 */
	@Test
	void givenQrSeenBeforeSwitchingPlan_whenListingTheNewOrder_thenItReadsQr() throws Exception {
		AppUser buyer = tagged("switch");
		long first = order(buyer, "CANCELLED", BASE);
		jdbc.update("update payment_order set cancelled_at = ?, cancel_reason = 'replaced' where id = ?",
				Timestamp.from(BASE.plusSeconds(30)), first);
		funnel(buyer, "checkout_qr_shown", "pro_3m", BASE.plusSeconds(10));
		long second = order(buyer, "PENDING", BASE.plusSeconds(30));

		Map<Long, String> stages = stages(inbox("q=" + tag + "&noise=true"));
		assertThat(stages).containsEntry(first, "QR").containsEntry(second, "QR");
	}

	/**
	 * Given open PENDING orders where one buyer copied the details and two only opened or saw the QR, when the admin
	 * opens the table, then the summary's pending (the "Đang chờ" tab) counts the first only and pendingBrowsing the
	 * other two.
	 */
	@Test
	void givenOpenOrdersWithAndWithoutIntent_whenSummarised_thenPendingCountsOnlyCopied() throws Exception {
		Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
		AppUser copied = tagged("c");
		order(copied, "PENDING", now.minusSeconds(120));
		funnel(copied, "checkout_copied", "memo", now.minusSeconds(60));
		AppUser sawQr = tagged("q");
		order(sawQr, "PENDING", now.minusSeconds(120));
		funnel(sawQr, "checkout_qr_shown", "pro_3m", now.minusSeconds(60));
		order(tagged("o"), "PENDING", now.minusSeconds(120));

		String body = inbox("q=" + tag);
		assertThat((Integer) JsonPath.read(body, "$.summary.pending")).isEqualTo(1);
		assertThat((Integer) JsonPath.read(body, "$.summary.pendingBrowsing")).isEqualTo(2);
		assertThat((Integer) JsonPath.read(body, "$.total")).as("every pending order is still listed").isEqualTo(3);
	}

	private AppUser tagged(String suffix) {
		AppUser user = existingUser();
		String email = tag + "-" + suffix + "-" + user.id() + "@example.com";
		jdbc.update("update app_user set email = ? where id = ?", email, user.id());
		return user;
	}

	private long order(AppUser who, String status, Instant createdAt) {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(alphabet.charAt(ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		return jdbc.queryForObject("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				    expires_at)
				values (?, ?, 'PRO_3M', 49000, 49000, 3, ?, ?, ?) returning id""", Long.class, code.toString(), who.id(),
				status, Timestamp.from(createdAt), Timestamp.from(createdAt.plusSeconds(86_400)));
	}

	/** A checkout funnel event as the browser reports it (one row per member, event, detail and Vietnam day). */
	private void funnel(AppUser user, String event, String detail, Instant at) {
		jdbc.update("""
				insert into funnel_event (day, event, detail, subject, user_id, created_at)
				values (?, ?, ?, ?, ?, ?)""", LocalDate.ofInstant(at, VN), event, detail, "u:" + user.id(), user.id(),
				Timestamp.from(at));
	}

	private String inbox(String query) throws Exception {
		return getAs(admin, "/api/admin/pro/inbox?" + query).andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	/** Order id to intentStage of the order rows. */
	private static Map<Long, String> stages(String body) {
		List<Number> ids = JsonPath.read(body, "$.items[?(@.kind == 'ORDER')].order.id");
		List<String> stages = JsonPath.read(body, "$.items[?(@.kind == 'ORDER')].order.intentStage");
		Map<Long, String> result = new HashMap<>();
		for (int index = 0; index < ids.size(); index++) {
			result.put(ids.get(index).longValue(), stages.get(index));
		}
		return result;
	}

}
