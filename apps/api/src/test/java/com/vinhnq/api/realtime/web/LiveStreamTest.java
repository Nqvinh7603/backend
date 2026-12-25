package com.vinhnq.api.realtime.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.RedisIntegrationSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.realtime.SseHub;
import com.vinhnq.api.shared.redis.RedisGateway;
import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

/** SSE live stream with Redis on: payment push to the buyer only, staff toasts, caps, same-site only. */
class LiveStreamTest extends RedisIntegrationSupport {

	@Autowired
	RedisGateway redis;

	@Autowired
	SseHub hub;

	@BeforeEach
	void plans() {
		awaitRedis(redis);
		jdbc.update("update pro_plan set price_vnd = 79000, months = 3, active = true where code = 'PRO_3M'");
		jdbc.update("update pro_promo set active = false");
	}

	private String order(AppUser user) throws Exception {
		String body = mvc
			.perform(post("/api/pro/orders").with(signedInAs(user)).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"plan\":\"PRO_3M\"}"))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		return JsonPath.read(body, "$.code");
	}

	private void sepay(String code) throws Exception {
		String body = "{\"id\":" + Math.abs(UUID.randomUUID().getMostSignificantBits() % 1_000_000_000L)
				+ ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":79000"
				+ ",\"code\":null,\"content\":\"MBVCB.1 " + code + " FT\",\"referenceCode\":\"FT" + code + "\"}";
		mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(jsonPath("$.result").value("CONFIRMED"));
	}

	/**
	 * Given buyer A and member B both have the live stream open,
	 * when SePay confirms A's payment,
	 * then A's stream gets order.paid with A's order code, and B's stream gets nothing about it.
	 */
	@Test
	void givenTwoMembersStreaming_whenSepayConfirmsA_thenOnlyAReceivesOrderPaid() throws Exception {
		AppUser a = existingUser();
		AppUser b = existingUser();
		MvcResult streamA = openStream(a);
		MvcResult streamB = openStream(b);
		assertThat(body(streamA)).contains("event:ready");

		String code = order(a);
		sepay(code);

		awaitEvent(streamA, "order.paid");
		assertThat(body(streamA)).contains("\"code\":\"" + code + "\"");
		Thread.sleep(300); // give a wrongly routed event the time to arrive
		assertThat(body(streamB)).doesNotContain("order.paid").doesNotContain(code);
	}

	/** Given A wrote a comment and A and B stream, when C replies to A, then only A's bell is told, with an id and no text. */
	@Test
	void givenAReply_thenOnlyThePersonRepliedToIsToldLive() throws Exception {
		AppUser a = existingUser();
		AppUser b = existingUser();
		String target = "question:kb-live-" + UUID.randomUUID().toString().substring(0, 8);
		Number top = JsonPath.read(comment(a, target, null, "Câu hỏi"), "$.id");
		MvcResult streamA = openStream(a);
		MvcResult streamB = openStream(b);

		comment(existingUser(), target, top.longValue(), "Nội dung trả lời");

		awaitEvent(streamA, "notification");
		assertThat(body(streamA)).doesNotContain("Nội dung trả lời");
		Thread.sleep(300);
		assertThat(body(streamB)).doesNotContain("event:notification");
	}

	private String comment(AppUser author, String target, Long parentId, String text) throws Exception {
		return mvc
			.perform(post("/api/comments").with(signedInAs(author)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"target\":\"" + target + "\",\"parentId\":" + parentId + ",\"body\":\"" + text + "\"}"))
			.andExpect(status().is2xxSuccessful())
			.andReturn().getResponse().getContentAsString();
	}

	/**
	 * Given a staff member with orders.view and a plain member streaming,
	 * when a member opens a new order,
	 * then only the staff stream gets admin.order.created (code + plan, no member identity).
	 */
	@Test
	void givenStaffAndMemberStreaming_whenOrderCreated_thenOnlyStaffGetsTheToast() throws Exception {
		AppUser staff = existingUser(SystemRole.ADMIN);
		AppUser member = existingUser();
		AppUser buyer = existingUser();
		MvcResult staffStream = openStream(staff);
		MvcResult memberStream = openStream(member);

		String code = order(buyer);

		awaitEvent(staffStream, "admin.order.created");
		assertThat(body(staffStream)).contains(code).contains("PRO_3M").doesNotContain(buyer.email());
		Thread.sleep(300);
		assertThat(body(memberStream)).doesNotContain("admin.order.created");
	}

	@Test
	void givenSixTabs_thenAtMostFiveStreamsPerUser_oldestClosed() throws Exception {
		AppUser user = existingUser();
		for (int i = 0; i < SseHub.PER_USER + 1; i++) {
			openStream(user);
		}
		assertThat(hub.openFor(user.id())).isEqualTo(SseHub.PER_USER);
	}

	@Test
	void givenCrossSiteOrigin_thenRefused_andGuestsNeedASession() throws Exception {
		AppUser user = existingUser();
		mvc.perform(get("/api/events/stream").with(signedInAs(user)).header("Origin", "https://evil.example"))
			.andExpect(status().isForbidden());
		mvc.perform(get("/api/events/stream").with(signedInAs(user)).header("Sec-Fetch-Site", "cross-site"))
			.andExpect(status().isForbidden());
		mvc.perform(get("/api/events/stream")).andExpect(status().isUnauthorized());
	}

}
