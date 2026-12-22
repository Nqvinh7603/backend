package com.vinhnq.api.contribution.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.contribution.domain.ContributorProgram;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Contributor program (phase 1): submit under the terms, pending limit, review with Pro reward, duplicate hints. */
class ContributorProgramTest extends IntegrationTestSupport {

	private AppUser member;

	private AppUser editor;

	@BeforeEach
	void setUp() {
		member = users.upsert(new GoogleProfile(UUID.randomUUID().toString(), uniqueEmail(), "Nguyễn Phương Duy",
				null, true));
		editor = existingUser(SystemRole.EDITOR);
	}

	// --- submission ---------------------------------------------------------------------------------------

	@Test
	void givenMember_whenOpeningForm_thenTermsVersionDefaultCreditAndLimit() throws Exception {
		mvc.perform(get("/api/contributions/program").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.termsVersion").value(ContributorProgram.TERMS_VERSION))
			.andExpect(jsonPath("$.defaultCredit").value("Duy N."))
			.andExpect(jsonPath("$.pending").value(0))
			.andExpect(jsonPath("$.maxPending").value(5))
			.andExpect(jsonPath("$.rewardDays").value(30));
	}

	@Test
	void givenTermsAccepted_whenSubmittingQuestion_then201PendingWithTermsAndCredit() throws Exception {
		String id = idOf(submit(member, question("Kafka đảm bảo thứ tự message thế nào?")));

		assertThat(jdbc.queryForObject(
				"select terms_version || '|' || (terms_accepted_at is not null) || '|' || credit_name || '|' || topic from contribution where id = ?::uuid",
				String.class, id))
			.isEqualTo(ContributorProgram.TERMS_VERSION + "|true|Duy N.|messaging-kafka");
		mvc.perform(get("/api/contributions/mine").with(signedInAs(member)))
			.andExpect(jsonPath("$[0].id").value(id))
			.andExpect(jsonPath("$[0].status").value("PENDING"))
			.andExpect(jsonPath("$[0].program").value(true))
			.andExpect(jsonPath("$[0].context").value("Vòng 2, công ty fintech, 11/2026"));
	}

	@Test
	void givenAnonymousCredit_whenSubmitting_thenCreditNameIsNull() throws Exception {
		String id = idOf(submit(member, json("POST", "Viết lại cache-aside", "Thân bài", "", true,
				ContributorProgram.TERMS_VERSION)));

		assertThat(jdbc.queryForObject("select credit_name from contribution where id = ?::uuid", String.class, id))
			.isNull();
	}

	@Test
	void givenTermsNotAccepted_whenSubmitting_then400() throws Exception {
		submit(member, json("QUESTION", "Q", "A", "Duy N.", false, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isBadRequest());
		submit(member, json("QUESTION", "Q", "A", "Duy N.", null, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenOldTermsVersion_whenSubmitting_then400() throws Exception {
		submit(member, json("QUESTION", "Q", "A", "Duy N.", true, "2020-01-01")).andExpect(status().isBadRequest());
	}

	@Test
	void givenInvalidFields_whenSubmitting_then400() throws Exception {
		// question without a topic
		submit(member, json("QUESTION", "Q", "A", "Duy N.", true, ContributorProgram.TERMS_VERSION)
			.replace("\"topic\":\"messaging-kafka\",", "")).andExpect(status().isBadRequest());
		// feedback is not a program type
		submit(member, json("FEEDBACK", "Q", "A", "Duy N.", true, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isBadRequest());
		// answer of a question over 8 000 characters; a post may be longer
		submit(member, json("QUESTION", "Q", "x".repeat(8001), "Duy N.", true, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isBadRequest());
		submit(member, json("POST", "P", "x".repeat(8001), "Duy N.", true, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isCreated());
		submit(member, json("POST", "P", "x".repeat(20001), "Duy N.", true, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isBadRequest());
		// credit name over 60 characters, empty title
		submit(member, json("QUESTION", "Q", "A", "x".repeat(61), true, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isBadRequest());
		submit(member, json("QUESTION", "", "A", "Duy N.", true, ContributorProgram.TERMS_VERSION))
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenFivePending_whenSubmittingSixth_then429PendingLimit() throws Exception {
		for (int i = 0; i < 5; i++) {
			submit(member, question("Q" + i)).andExpect(status().isCreated());
		}

		submit(member, question("Q5")).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("pending_limit"));
	}

	@Test
	void givenFivePendingAndOneReviewed_whenSubmitting_then201() throws Exception {
		String first = idOf(submit(member, question("Q0")));
		for (int i = 1; i < 5; i++) {
			submit(member, question("Q" + i)).andExpect(status().isCreated());
		}
		review(first, "REJECTED", "Trùng câu đã có").andExpect(status().isOk());

		submit(member, question("Q5")).andExpect(status().isCreated());
	}

	@Test
	void givenAnonymousVisitor_whenSubmitting_then401() throws Exception {
		mvc.perform(post("/api/contributions/program").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(question("x"))).andExpect(status().isUnauthorized());
	}

	// --- review and reward --------------------------------------------------------------------------------

	@Test
	void givenProgramItem_whenAccepted_thenThirtyDaysProOnceAndMailQueued() throws Exception {
		String id = idOf(submit(member, question("Consumer group rebalance là gì?")));

		review(id, "ACCEPTED", null).andExpect(status().isOk()).andExpect(jsonPath("$.rewardedAt").isNotEmpty());
		review(id, "ACCEPTED", null).andExpect(status().isConflict());

		assertThat(contributionGrants()).isEqualTo(1);
		Instant end = jdbc.queryForObject(
				"select expires_at from entitlement where user_id = ? and source = 'CONTRIBUTION'", Timestamp.class,
				member.id())
			.toInstant();
		assertThat(Duration.between(Instant.now(), end).toDays()).isBetween(29L, 30L);
		mvc.perform(get("/api/me").with(signedInAs(member))).andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(auditRows("contribution.review", "contribution:" + id)).isEqualTo(1);
		var mail = lastMailTo(member.email());
		assertThat(mail.subject()).contains("+30 ngày Pro");
		assertThat(mail.text()).contains("Consumer group rebalance là gì?").contains("/me/contributions/");
	}

	@Test
	void givenAReviewersOwnItem_whenTheyAcceptIt_then403_butAnotherReviewerOrTheOwnerCan() throws Exception {
		String own = idOf(submit(editor, question("Outbox pattern dùng khi nào?")));
		review(editor, own, "ACCEPTED", null).andExpect(status().isForbidden());
		assertThat(jdbc.queryForObject("select status from contribution where id = ?::uuid", String.class, own))
			.isEqualTo("PENDING");
		review(existingUser(SystemRole.EDITOR), own, "ACCEPTED", null).andExpect(status().isOk());

		String withdrawn = idOf(submit(editor, question("Saga và 2PC khác nhau ở đâu?")));
		review(editor, withdrawn, "REJECTED", "Trùng câu khác").andExpect(status().isOk());

		AppUser owner = existingUser(SystemRole.OWNER);
		String ofOwner = idOf(submit(owner, question("Idempotency key lưu bao lâu?")));
		review(owner, ofOwner, "ACCEPTED", null).andExpect(status().isOk());
	}

	@Test
	void givenActivePro_whenAccepted_thenDaysStackAfterCurrentPeriod() throws Exception {
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'PAYMENT', now(), now() + interval '10 days')",
				member.id());
		String id = idOf(submit(member, question("Idempotent consumer?")));

		review(id, "ACCEPTED", null).andExpect(status().isOk());

		Instant end = jdbc.queryForObject(
				"select expires_at from entitlement where user_id = ? and source = 'CONTRIBUTION'", Timestamp.class,
				member.id())
			.toInstant();
		assertThat(Duration.between(Instant.now(), end).toDays()).isBetween(39L, 40L);
	}

	@Test
	void givenProgramItem_whenRejected_thenNoProAndNoMailAndReasonShown() throws Exception {
		String id = idOf(submit(member, question("Câu chép từ trang khác")));

		review(id, "REJECTED", "Chép từ trang khác").andExpect(status().isOk());

		assertThat(contributionGrants()).isZero();
		deliverMail();
		assertThat(mailbox.sentTo(member.email())).noneMatch(m -> m.subject().contains("Pro"));
		mvc.perform(get("/api/contributions/mine").with(signedInAs(member)))
			.andExpect(jsonPath("$[0].status").value("REJECTED"))
			.andExpect(jsonPath("$[0].reviewNote").value("Chép từ trang khác"));
	}

	@Test
	void givenProgramItem_whenRejectedWithoutReason_then400() throws Exception {
		String id = idOf(submit(member, question("Q")));

		review(id, "REJECTED", null).andExpect(status().isBadRequest());
		review(id, "REJECTED", "  ").andExpect(status().isBadRequest());
	}

	@Test
	void givenUnderPostSuggestion_whenAccepted_thenNoReward() throws Exception {
		String id = JsonPath.read(mvc.perform(post("/api/contributions").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"type\":\"QUESTION\",\"postSlug\":\"jvm/gc\",\"locale\":\"vi\",\"title\":\"T\",\"body\":\"B\"}"))
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString(), "$.id");

		review(id, "ACCEPTED", null).andExpect(status().isOk());

		assertThat(contributionGrants()).isZero();
	}

	@Test
	void givenAcceptedItem_whenEditorSetsContentSlug_thenAuthorSeesIt() throws Exception {
		String id = idOf(submit(member, question("Q")));
		review(id, "ACCEPTED", null).andExpect(status().isOk());

		contentSlug(id, "kafka-thu-tu-message").andExpect(status().isOk())
			.andExpect(jsonPath("$.contentSlug").value("kafka-thu-tu-message"));
		contentSlug(id, "Bad Slug!").andExpect(status().isBadRequest());

		mvc.perform(get("/api/contributions/mine").with(signedInAs(member)))
			.andExpect(jsonPath("$[0].contentSlug").value("kafka-thu-tu-message"));
		assertThat(auditRows("contribution.content_slug", "contribution:" + id)).isEqualTo(1);
	}

	@Test
	void givenPendingItem_whenSettingContentSlug_then409() throws Exception {
		String id = idOf(submit(member, question("Q")));

		contentSlug(id, "kafka-thu-tu-message").andExpect(status().isConflict());
	}

	@Test
	void givenMember_whenCallingAdminEndpoints_then403() throws Exception {
		String id = idOf(submit(member, question("Q")));

		mvc.perform(get("/api/admin/contributions/" + id + "/similar").with(signedInAs(member)))
			.andExpect(status().isForbidden());
	}

	// --- duplicate hint -----------------------------------------------------------------------------------

	@Test
	void givenSimilarQuestionInCatalogAndQueue_whenEditorAsksSimilar_thenBothListedBestFirst() throws Exception {
		String marker = UUID.randomUUID().toString().substring(0, 6);
		String catalogSlug = "kafka-ordering-" + marker;
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date, sort_title)
				values ('question', ?, ?, ?, 'messaging-kafka', 'Kafka', now(), ?)
				""", catalogSlug, "Kafka đảm bảo thứ tự message thế nào " + marker,
				"How does Kafka keep message order " + marker, "kafka " + marker);
		String other = idOf(submit(existingUser(), question("Kafka đảm bảo thứ tự message ra sao " + marker)));
		String id = idOf(submit(member, question("Kafka đảm bảo thứ tự message thế nào? " + marker)));
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, group_key, group_label, sort_date, sort_title)
				values ('question', ?, 'Redis pipeline là gì', 'caching-redis', 'Redis', now(), 'redis')
				""", "redis-pipeline-" + marker);

		String body = mvc.perform(get("/api/admin/contributions/" + id + "/similar").with(signedInAs(editor)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();

		List<String> refs = JsonPath.read(body, "$[*].ref");
		assertThat(refs).contains(catalogSlug, other).doesNotContain(id, "redis-pipeline-" + marker);
		assertThat(refs.indexOf(catalogSlug)).isLessThan(refs.indexOf(other));
		assertThat(JsonPath.<List<String>>read(body, "$[?(@.ref == '" + catalogSlug + "')].kind"))
			.containsExactly("question");
		assertThat(JsonPath.<List<String>>read(body, "$[?(@.ref == '" + catalogSlug + "')].topic"))
			.containsExactly("messaging-kafka");
	}

	// --- helpers ------------------------------------------------------------------------------------------

	private int contributionGrants() {
		return jdbc.queryForObject("select count(*) from entitlement where user_id = ? and source = 'CONTRIBUTION'",
				Integer.class, member.id());
	}

	private static String question(String title) {
		return json("QUESTION", title, "## Trả lời ngắn\\n\\nPartition giữ thứ tự.", "Duy N.", true,
				ContributorProgram.TERMS_VERSION);
	}

	private static String json(String type, String title, String body, String credit, Boolean accept,
			String version) {
		return "{\"type\":\"" + type + "\",\"topic\":\"messaging-kafka\",\"level\":\"mid\",\"locale\":\"vi\""
				+ ",\"title\":\"" + title + "\",\"body\":\"" + body + "\""
				+ ",\"context\":\"Vòng 2, công ty fintech, 11/2026\",\"creditName\":\"" + credit + "\""
				+ (accept == null ? "" : ",\"acceptTerms\":" + accept) + ",\"termsVersion\":\"" + version + "\"}";
	}

	private ResultActions submit(AppUser author, String json) throws Exception {
		return mvc.perform(post("/api/contributions/program").with(signedInAs(author))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions review(String id, String status, String note) throws Exception {
		return review(editor, id, status, note);
	}

	private ResultActions review(AppUser reviewer, String id, String status, String note) throws Exception {
		String json = note == null ? "{\"status\":\"" + status + "\"}"
				: "{\"status\":\"" + status + "\",\"note\":\"" + note + "\"}";
		return mvc.perform(patch("/api/admin/contributions/" + id).with(signedInAs(reviewer))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions contentSlug(String id, String slug) throws Exception {
		return mvc.perform(put("/api/admin/contributions/" + id + "/content-slug").with(signedInAs(editor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"slug\":\"" + slug + "\"}"));
	}

	private static String idOf(ResultActions created) throws Exception {
		return JsonPath.read(created.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),
				"$.id");
	}

}
