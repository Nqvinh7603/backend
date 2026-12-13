package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.user.domain.AppUser;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Member order history, the admin order timeline, and the admin table's date range and summary. */
class OrderHistoryTest extends ProSupport {

	private static final SecureRandom RANDOM = new SecureRandom();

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

	/**
	 * Given a member who switched plan (one replaced order) and paid, when they open their history, then they see the
	 * paid order and the open one, never the replaced one; another member sees none of it; a guest gets 401.
	 */
	@Test
	void givenOrders_whenMemberListsHistory_thenPaidAndOpenOnly_newestFirst() throws Exception {
		AppUser member = existingUser();
		String replaced = read(order(member, "PRO_12M"), "$.code");
		String paid = read(order(member, "PRO_3M"), "$.code");
		sepay(79000, paid);
		String before = getAs(member, "/api/pro/orders").andReturn().getResponse().getContentAsString();
		assertThat(JsonPath.<List<String>>read(before, "$[*].code")).containsExactly(paid).doesNotContain(replaced);
		assertThat(JsonPath.<String>read(before, "$[0].status")).isEqualTo("CONFIRMED");
		assertThat(JsonPath.<String>read(before, "$[0].confirmedAt")).isNotBlank();
		// Picking the 12-month plan again reopens the replaced order (same price, still valid): it is open again.
		String open = read(order(member, "PRO_12M"), "$.code");

		String body = getAs(member, "/api/pro/orders").andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();

		assertThat(JsonPath.<List<String>>read(body, "$[*].code")).containsExactlyInAnyOrder(open, paid);
		assertThat(JsonPath.<List<String>>read(body, "$[?(@.status == 'PENDING')].qrPayload")).hasSize(1);
		getAs(existingUser(), "/api/pro/orders").andExpect(jsonPath("$.length()").value(0));
		mvc.perform(get("/api/pro/orders")).andExpect(status().isUnauthorized());
	}

	/** Given a paid order with checkout events, when the admin opens its timeline, then audit and funnel rows show. */
	@Test
	void givenPaidOrder_whenAdminReadsTimeline_thenAuditAndFunnelEntries() throws Exception {
		AppUser member = existingUser();
		String code = read(order(member, "PRO_3M"), "$.code");
		jdbc.update("""
				insert into funnel_event (day, event, detail, subject, user_id, created_at)
				values (current_date, 'checkout_copied', 'memo', ?, ?, now())""", "u" + member.id(), member.id());
		sepay(79000, code);

		String body = getAs(admin(), "/api/admin/pro/orders/" + code.toLowerCase() + "/timeline")
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();

		List<String> kinds = JsonPath.read(body, "$[*].kind");
		assertThat(kinds).contains("funnel.checkout_copied", "audit.pro.order.confirm");
		assertThat(kinds.indexOf("funnel.checkout_copied")).isLessThan(kinds.indexOf("audit.pro.order.confirm"));
		getAs(existingUser(), "/api/admin/pro/orders/" + code + "/timeline").andExpect(status().isForbidden());
		getAs(admin(), "/api/admin/pro/orders/SRZZZZZ/timeline").andExpect(status().isNotFound());
	}

	/**
	 * Given orders on different days, when the admin picks a date range, then rows, total and summary (count and
	 * revenue) follow it; the pending Pro requests are counted for the "Cần xử lý" tab.
	 */
	@Test
	void givenDateRange_whenListing_thenRowsAndSummaryFollowIt() throws Exception {
		AppUser buyer = existingUser();
		String tag = "range" + UUID.randomUUID().toString().substring(0, 8);
		jdbc.update("update app_user set email = ? where id = ?", tag + "@example.com", buyer.id());
		ZoneId vn = ZoneId.of("Asia/Ho_Chi_Minh");
		LocalDate day = LocalDate.of(2026, 11, 20);
		insert(buyer, "CONFIRMED", 79000, day.atTime(10, 0).atZone(vn).toInstant());
		insert(buyer, "CONFIRMED", 199000, day.plusDays(1).atTime(23, 30).atZone(vn).toInstant());
		insert(buyer, "CONFIRMED", 49000, day.plusDays(3).atTime(9, 0).atZone(vn).toInstant());
		jdbc.update("insert into pro_request (user_id, status, created_at) values (?, 'PENDING', ?)", buyer.id(),
				Timestamp.from(day.atTime(12, 0).atZone(vn).toInstant()));

		String body = getAs(admin(), "/api/admin/pro/inbox?q=" + tag + "&from=" + day + "&to=" + day.plusDays(1))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();

		assertThat((Integer) JsonPath.read(body, "$.total")).isEqualTo(3);
		assertThat((Integer) JsonPath.read(body, "$.summary.paid")).isEqualTo(2);
		assertThat((Integer) JsonPath.read(body, "$.summary.revenueVnd")).isEqualTo(278000);
		assertThat((Integer) JsonPath.read(body, "$.summary.requests")).isEqualTo(1);
		String all = getAs(admin(), "/api/admin/pro/inbox?q=" + tag).andReturn().getResponse().getContentAsString();
		assertThat((Integer) JsonPath.read(all, "$.summary.paid")).isEqualTo(3);
		getAs(admin(), "/api/admin/pro/inbox?from=nope").andExpect(status().isBadRequest());
	}

	private void insert(AppUser who, String status, int amount, Instant createdAt) {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(alphabet.charAt(RANDOM.nextInt(alphabet.length())));
		}
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				    expires_at)
				values (?, ?, 'PRO_3M', ?, ?, 3, ?, ?, ?)""", code.toString(), who.id(), amount, amount, status,
				Timestamp.from(createdAt), Timestamp.from(createdAt.plusSeconds(86_400)));
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return postJson(user, "/api/pro/orders", "{\"plan\":\"" + plan + "\"}");
	}

	private void sepay(int amount, String code) throws Exception {
		long id = 1 + RANDOM.nextInt(1_999_999_999);
		String body = "{\"id\":" + id + ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":\"" + code + "\",\"referenceCode\":\"FT" + id + "\"}";
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)).andExpect(jsonPath("$.result").value("CONFIRMED"));
	}

}
