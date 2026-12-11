package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * GET /api/admin/pro/inbox: payment orders and Pro requests in one table (admin "Đơn hàng"). Every test gives its
 * buyers a tagged email and searches for the tag, so rows of other tests never show up.
 */
class ProInboxTest extends ProSupport {

	private AppUser admin;

	private String tag;

	private final Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);

	@BeforeEach
	void setUp() {
		admin = admin();
		tag = "inbox" + UUID.randomUUID().toString().substring(0, 8);
	}

	@Test
	void givenOrdersAndRequests_whenListingAll_thenActionRowsPinnedThenNewestFirst() throws Exception {
		AppUser buyer = tagged("a");
		long oldClaimed = order(buyer, "PAID_CLAIMED", now.minusSeconds(3600));
		long newConfirmed = order(buyer, "CONFIRMED", now.minusSeconds(60));
		long oldPending = request(buyer, "PENDING", now.minusSeconds(7200));
		long newApproved = request(tagged("b"), "APPROVED", now.minusSeconds(30));
		long midCancelled = order(buyer, "CANCELLED", now.minusSeconds(600));

		String body = inbox("q=" + tag);

		assertThat(rows(body)).containsExactly("ORDER:" + oldClaimed, "REQUEST:" + oldPending,
				"REQUEST:" + newApproved, "ORDER:" + newConfirmed, "ORDER:" + midCancelled);
		assertThat(JsonPath.<List<Boolean>>read(body, "$.items[*].pinned")).containsExactly(true, true, false, false,
				false);
		assertThat((Integer) JsonPath.read(body, "$.total")).isEqualTo(5);
		assertThat((Integer) JsonPath.read(body, "$.pinned")).isEqualTo(2);
		assertThat((String) JsonPath.read(body, "$.items[0].order.status")).isEqualTo("PAID_CLAIMED");
		assertThat((Object) JsonPath.read(body, "$.items[0].request")).isNull();
		assertThat((String) JsonPath.read(body, "$.items[1].request.status")).isEqualTo("PENDING");
		assertThat((String) JsonPath.read(body, "$.items[1].request.user.email")).isEqualTo(buyer.email());
		assertThat((Integer) JsonPath.read(body, "$.page")).isZero();
	}

	@Test
	void givenKindAndStatusFilters_whenListing_thenOnlyMatchingRowsAndCounts() throws Exception {
		AppUser buyer = tagged("a");
		long claimed = order(buyer, "PAID_CLAIMED", now.minusSeconds(100));
		long confirmed = order(buyer, "CONFIRMED", now.minusSeconds(50));
		long pending = request(buyer, "PENDING", now.minusSeconds(10));
		long rejected = request(buyer, "REJECTED", now.minusSeconds(5));

		assertThat(rows(inbox("q=" + tag + "&kind=ORDER"))).containsExactly("ORDER:" + claimed, "ORDER:" + confirmed);
		assertThat(rows(inbox("q=" + tag + "&kind=request"))).containsExactly("REQUEST:" + pending,
				"REQUEST:" + rejected);
		String action = inbox("q=" + tag + "&status=ACTION");
		assertThat(rows(action)).containsExactly("REQUEST:" + pending, "ORDER:" + claimed);
		assertThat((Integer) JsonPath.read(action, "$.total")).isEqualTo(2);
		assertThat(rows(inbox("q=" + tag + "&status=confirmed"))).containsExactly("ORDER:" + confirmed);
		String pendingBoth = inbox("q=" + tag + "&status=PENDING&kind=ALL");
		assertThat(rows(pendingBoth)).containsExactly("REQUEST:" + pending);
		assertThat((Integer) JsonPath.read(pendingBoth, "$.pinned")).isEqualTo(1);
	}

	@Test
	void givenCancelledOrderWithBankRef_whenListing_thenDetailFieldsReturned() throws Exception {
		AppUser buyer = tagged("a");
		long cancelled = order(buyer, "CANCELLED", now.minusSeconds(600));
		Instant cancelledAt = now.minusSeconds(300);
		String ref = "FT" + tag;
		jdbc.update("update payment_order set cancelled_at = ?, cancel_reason = 'duplicate', provider_ref = ? where id = ?",
				Timestamp.from(cancelledAt), ref, cancelled);

		String body = inbox("q=" + tag + "&kind=ORDER");

		assertThat(rows(body)).containsExactly("ORDER:" + cancelled);
		assertThat(Instant.parse(JsonPath.read(body, "$.items[0].order.cancelledAt"))).isEqualTo(cancelledAt);
		assertThat((String) JsonPath.read(body, "$.items[0].order.cancelReason")).isEqualTo("duplicate");
		assertThat((String) JsonPath.read(body, "$.items[0].order.providerRef")).isEqualTo(ref);
		assertThat((Integer) JsonPath.read(body, "$.items[0].order.regularPriceVnd")).isEqualTo(49000);
	}

	/**
	 * Given orders that need nobody (replaced at checkout, expired, pending past expiry) next to real ones, when the
	 * admin opens the table, then only the real ones are listed and counted; noise=true lists them all; the EXPIRED
	 * filter always shows expired orders; the summary counts real orders only.
	 */
	@Test
	void givenReplacedAndExpiredOrders_whenListingByDefault_thenHidden_andNoiseToggleShowsThem() throws Exception {
		AppUser buyer = tagged("a");
		long replaced = order(buyer, "CANCELLED", now.minusSeconds(700));
		jdbc.update("update payment_order set cancelled_at = ?, cancel_reason = 'replaced' where id = ?",
				Timestamp.from(now.minusSeconds(690)), replaced);
		long cancelled = order(buyer, "CANCELLED", now.minusSeconds(600));
		jdbc.update("update payment_order set cancel_reason = 'duplicate' where id = ?", cancelled);
		long expired = order(buyer, "EXPIRED", now.minusSeconds(500));
		long stale = order(buyer, "PENDING", now.minusSeconds(400));
		jdbc.update("update payment_order set expires_at = ? where id = ?", Timestamp.from(now.minusSeconds(10)), stale);
		long pending = order(tagged("b"), "PENDING", now.minusSeconds(300));
		long confirmed = order(buyer, "CONFIRMED", now.minusSeconds(200));
		long claimed = order(tagged("c"), "PAID_CLAIMED", now.minusSeconds(100));

		String body = inbox("q=" + tag);
		assertThat(rows(body)).containsExactly("ORDER:" + claimed, "ORDER:" + confirmed, "ORDER:" + pending,
				"ORDER:" + cancelled);
		assertThat((Integer) JsonPath.read(body, "$.total")).isEqualTo(4);
		assertThat((Integer) JsonPath.read(body, "$.summary.paid")).isEqualTo(1);
		// The pending order's buyer never copied the transfer details: not waiting, only browsing (11/12/2026).
		assertThat((Integer) JsonPath.read(body, "$.summary.pending")).isZero();
		assertThat((Integer) JsonPath.read(body, "$.summary.pendingBrowsing")).isEqualTo(1);
		assertThat((Integer) JsonPath.read(body, "$.summary.claimed")).isEqualTo(1);

		String all = inbox("q=" + tag + "&noise=true");
		assertThat(rows(all)).containsExactly("ORDER:" + claimed, "ORDER:" + confirmed, "ORDER:" + pending,
				"ORDER:" + stale, "ORDER:" + expired, "ORDER:" + cancelled, "ORDER:" + replaced);
		assertThat((Integer) JsonPath.read(all, "$.total")).isEqualTo(7);
		assertThat((Integer) JsonPath.read(all, "$.summary.pendingBrowsing")).isEqualTo(1);

		assertThat(rows(inbox("q=" + tag + "&status=CANCELLED"))).containsExactly("ORDER:" + cancelled);
		assertThat(rows(inbox("q=" + tag + "&status=CANCELLED&noise=true"))).containsExactly("ORDER:" + cancelled,
				"ORDER:" + replaced);
		assertThat(rows(inbox("q=" + tag + "&status=EXPIRED"))).containsExactly("ORDER:" + expired);
		// The summary ignores the kind / status filter: it is about the search.
		assertThat((Integer) JsonPath.read(inbox("q=" + tag + "&kind=REQUEST"), "$.summary.paid")).isEqualTo(1);
	}

	@Test
	void givenOrderCode_whenSearching_thenThatOrderOnly() throws Exception {
		AppUser buyer = tagged("a");
		long target = order(buyer, "PENDING", now.minusSeconds(10));
		order(tagged("b"), "PENDING", now.minusSeconds(20));
		String code = jdbc.queryForObject("select code from payment_order where id = ?", String.class, target);

		assertThat(rows(inbox("q=" + code.toLowerCase()))).containsExactly("ORDER:" + target);
	}

	@Test
	void givenMoreRowsThanSize_whenPagingByNumber_thenEveryRowOnceInTableOrder_totalsOnEveryPage() throws Exception {
		AppUser buyer = tagged("a");
		List<String> expected = new ArrayList<>();
		expected.add("ORDER:" + order(buyer, "PAID_CLAIMED", now.minusSeconds(500)));
		expected.add("REQUEST:" + request(buyer, "PENDING", now.minusSeconds(900)));
		// Same instant on both kinds: the tie breaks on kind, then id, so no row is skipped or repeated.
		Instant tie = now.minusSeconds(100);
		long tiedOrder = order(buyer, "CANCELLED", tie);
		long tiedRequest = request(buyer, "APPROVED", tie);
		expected.add("REQUEST:" + tiedRequest);
		expected.add("ORDER:" + tiedOrder);
		expected.add("ORDER:" + order(buyer, "CONFIRMED", now.minusSeconds(300)));

		List<String> seen = new ArrayList<>();
		for (int page = 0; page < 3; page++) {
			String body = inbox("q=" + tag + "&size=2&page=" + page);
			seen.addAll(rows(body));
			assertThat((Integer) JsonPath.read(body, "$.total")).isEqualTo(5);
			assertThat((Integer) JsonPath.read(body, "$.pinned")).isEqualTo(2);
			assertThat((Integer) JsonPath.read(body, "$.page")).isEqualTo(page);
		}

		assertThat(seen).containsExactlyElementsOf(expected);
		// Counts follow the filter, like the rows.
		String action = inbox("q=" + tag + "&status=ACTION");
		assertThat(rows(action)).containsExactlyElementsOf(expected.subList(0, 2));
		assertThat((Integer) JsonPath.read(action, "$.total")).isEqualTo(2);
	}

	@Test
	void givenNoMembersApprove_whenListing_thenRefused() throws Exception {
		mvc.perform(get("/api/admin/pro/inbox").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/pro/inbox").with(signedInAs(existingUser(SystemRole.EDITOR))))
			.andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/pro/inbox")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenBadParameters_whenListing_then400() throws Exception {
		for (String query : List.of("kind=NOPE", "status=GONE", "page=-1", "size=0", "size=1001")) {
			mvc.perform(get("/api/admin/pro/inbox?" + query).with(signedInAs(admin))).andExpect(status().isBadRequest());
		}
		getAs(admin, "/api/admin/pro/inbox?size=1000").andExpect(status().isOk());
	}

	private AppUser tagged(String suffix) {
		AppUser user = existingUser();
		String email = tag + "-" + suffix + "-" + user.id() + "@example.com";
		jdbc.update("update app_user set email = ? where id = ?", email, user.id());
		return users.requireBySub(user.googleSub());
	}

	private long order(AppUser who, String status, Instant createdAt) {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(alphabet.charAt(java.util.concurrent.ThreadLocalRandom.current().nextInt(alphabet.length())));
		}
		return jdbc.queryForObject("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				    expires_at)
				values (?, ?, 'PRO_3M', 49000, 49000, 3, ?, ?, ?) returning id""", Long.class, code.toString(), who.id(),
				status, Timestamp.from(createdAt), Timestamp.from(createdAt.plusSeconds(86_400)));
	}

	private long request(AppUser who, String status, Instant createdAt) {
		return jdbc.queryForObject("""
				insert into pro_request (user_id, status, created_at, decided_at)
				values (?, ?, ?, case when ? = 'PENDING' then null else now() end) returning id""", Long.class, who.id(),
				status, Timestamp.from(createdAt), status);
	}

	private String inbox(String query) throws Exception {
		return getAs(admin, "/api/admin/pro/inbox?" + query).andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	/** "KIND:id" of each row, in table order. */
	private static List<String> rows(String body) {
		List<String> kinds = JsonPath.read(body, "$.items[*].kind");
		List<String> result = new ArrayList<>();
		for (int index = 0; index < kinds.size(); index++) {
			String path = "ORDER".equals(kinds.get(index)) ? "order" : "request";
			Number id = JsonPath.read(body, "$.items[" + index + "]." + path + ".id");
			result.add(kinds.get(index) + ":" + id.longValue());
		}
		return result;
	}

}
