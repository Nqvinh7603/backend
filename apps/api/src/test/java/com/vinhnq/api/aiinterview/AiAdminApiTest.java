package com.vinhnq.api.aiinterview;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.aiinterview.application.GradingModel;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Admin "which member used the AI" lists through the real security chain and Postgres, Claude stubbed. Lists are
 * narrowed with {@code q=<member email>} so rows of other tests never mix in.
 */
class AiAdminApiTest extends IntegrationTestSupport {

	private static final String GOOD = """
			{"score": 7, "verdict": "pass", "covered": ["WAL"], "missing": ["undo log"], "mistakes": [],
			 "better_answer": "ACID là...", "follow_up": "Tắt fsync thì sao?"}""";

	@MockitoBean
	GradingModel model;

	private String topic;

	@BeforeEach
	void stubAndSeed() {
		setFlag("ai_interview", "MEMBER");
		when(model.configured()).thenReturn(true);
		when(model.grade(any(), anyString())).thenReturn(
				new ModelReply(ModelReply.Outcome.OK, GOOD, new TokenUsage(2_000, 1_500, 0, 1_000), null, "claude-opus-5-5"));
		topic = "adm-" + UUID.randomUUID().toString().substring(0, 8);
		question(topic + "-a");
		question(topic + "-b");
	}

	@AfterEach
	void resetGlobalAiState() {
		jdbc.update("delete from ai_call");
		jdbc.update("delete from ai_spend_month");
	}

	@Test
	void givenAMember_whenReadingTheAdminLists_then403() throws Exception {
		AppUser member = existingUser();

		mvc.perform(get("/api/admin/ai-interview/sessions").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/ai-interview/sessions/1").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/ai-interview/members").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/ai-interview/members")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenAGradedAnswer_whenTheOwnerOpensTheSession_thenMemberTierAnswersAndPerCallCostAndTheViewIsAudited()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		String publicId = start(member);
		answer(member, publicId, 0, "Atomicity nghĩa là tất cả hoặc không.");

		String list = mvc.perform(get("/api/admin/ai-interview/sessions").param("q", member.email()).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].userId").value(member.id()))
			.andExpect(jsonPath("$.items[0].email").value(member.email()))
			.andExpect(jsonPath("$.items[0].tier").value("FREE"))
			.andExpect(jsonPath("$.items[0].status").value("IN_PROGRESS"))
			.andExpect(jsonPath("$.items[0].questions").value(2))
			.andExpect(jsonPath("$.items[0].answered").value(1))
			.andExpect(jsonPath("$.items[0].average").value(7.0))
			.andExpect(jsonPath("$.items[0].costUsd").value(0.0382))
			.andReturn()
			.getResponse()
			.getContentAsString();
		long id = ((Number) JsonPath.read(list, "$.items[0].id")).longValue();

		mvc.perform(get("/api/admin/ai-interview/sessions/" + id).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.session.email").value(member.email()))
			.andExpect(jsonPath("$.items.length()").value(2))
			.andExpect(jsonPath("$.items[0].answer").value("Atomicity nghĩa là tất cả hoặc không."))
			.andExpect(jsonPath("$.items[0].grade.missing[0]").value("undo log"))
			.andExpect(jsonPath("$.items[0].calls[0].kind").value("ANSWER"))
			.andExpect(jsonPath("$.items[0].calls[0].inputTokens").value(2000))
			.andExpect(jsonPath("$.items[0].calls[0].costUsd").value(0.0382))
			.andExpect(jsonPath("$.items[1].calls.length()").value(0));
		assertThat(auditRows("ai.session.view", "ai_session:" + id)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select tier from ai_call where session_id = ?", String.class, id)).isEqualTo("FREE");
	}

	@Test
	void givenTheMemberDeletedTheSession_whenAdminsLook_thenDeletedByMemberWithItsCostAndNoContent() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		String publicId = start(member);
		answer(member, publicId, 0, "Câu trả lời riêng tư của thành viên.");
		mvc.perform(delete("/api/ai-interview/sessions/" + publicId).with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isNoContent());
		mvc.perform(get("/api/ai-interview/sessions/" + publicId).with(signedInAs(member))).andExpect(status().isNotFound());
		mvc.perform(get("/api/ai-interview/sessions").with(signedInAs(member)))
			.andExpect(jsonPath("$.length()").value(0));

		String list = mvc
			.perform(get("/api/admin/ai-interview/sessions").param("q", member.email())
				.param("status", "DELETED")
				.with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].status").value("DELETED"))
			.andExpect(jsonPath("$.items[0].questions").doesNotExist())
			.andExpect(jsonPath("$.items[0].average").doesNotExist())
			.andExpect(jsonPath("$.items[0].answered").value(1))
			.andExpect(jsonPath("$.items[0].costUsd").value(0.0382))
			.andReturn()
			.getResponse()
			.getContentAsString();
		long id = ((Number) JsonPath.read(list, "$.items[0].id")).longValue();
		String detail = mvc.perform(get("/api/admin/ai-interview/sessions/" + id).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(0))
			.andExpect(jsonPath("$.calls.length()").value(1))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(detail).doesNotContain("riêng tư").doesNotContain("undo log").doesNotContain("Câu " + topic);
		assertThat(jdbc.queryForObject("select count(*) from ai_interview_item i join ai_interview_session s on s.id = i.session_id where s.id = ?",
				Integer.class, id)).isZero();
		mvc.perform(get("/api/admin/ai-interview/sessions").param("q", member.email())
			.param("status", "IN_PROGRESS")
			.with(signedInAs(owner))).andExpect(jsonPath("$.total").value(0));
	}

	@Test
	void givenThreeSessions_whenPaged_thenNewestFirstWithTheFilteredTotalAndTierFilterNarrows() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		String first = start(member);
		start(member);
		String third = start(member);

		mvc.perform(get("/api/admin/ai-interview/sessions").param("q", member.email())
			.param("size", "2")
			.with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$.items.length()").value(2));
		String page2 = mvc.perform(get("/api/admin/ai-interview/sessions").param("q", member.email())
			.param("size", "2")
			.param("page", "1")
			.with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(3))
			.andExpect(jsonPath("$.items.length()").value(1))
			.andReturn()
			.getResponse()
			.getContentAsString();
		long oldest = ((Number) JsonPath.read(page2, "$.items[0].id")).longValue();
		assertThat(jdbc.queryForObject("select public_id::text from ai_interview_session where id = ?", String.class, oldest))
			.isEqualTo(first)
			.isNotEqualTo(third);
		mvc.perform(get("/api/admin/ai-interview/sessions").param("q", member.email())
			.param("tier", "max")
			.with(signedInAs(owner))).andExpect(jsonPath("$.total").value(0));
		mvc.perform(get("/api/admin/ai-interview/sessions").param("tier", "gold").with(signedInAs(owner)))
			.andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/ai-interview/sessions").param("from", "2026-12-10")
			.param("to", "2026-12-01")
			.with(signedInAs(owner))).andExpect(status().isBadRequest());
	}

	@Test
	void givenInterviewAndOttoUse_whenPerMemberUsageAsked_thenCountsAndCostButNeverTheOttoText() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		String publicId = start(member);
		answer(member, publicId, 0, "Một câu trả lời.");
		String secret = "otto-secret-" + UUID.randomUUID();
		jdbc.update("""
				insert into ai_call (user_id, model, kind, outcome, cost_usd, tier, local_day, local_month)
				values (?, 'claude-haiku-5-5', 'CHAT', 'OK', 0.004, 'FREE', (now() at time zone 'Asia/Ho_Chi_Minh')::date,
				        date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date)""", member.id());
		jdbc.update("insert into otto_message (user_id, lang, tier, question, answer, outcome) values (?, 'vi', 'FREE', ?, ?, 'OK')",
				member.id(), secret, secret + "-answer");

		String body = mvc.perform(get("/api/admin/ai-interview/members").param("q", member.email()).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].userId").value(member.id()))
			.andExpect(jsonPath("$.items[0].email").value(member.email()))
			.andExpect(jsonPath("$.items[0].tier").value("FREE"))
			.andExpect(jsonPath("$.items[0].answersToday").value(1))
			.andExpect(jsonPath("$.items[0].answers30d").value(1))
			.andExpect(jsonPath("$.items[0].ottoToday").value(1))
			.andExpect(jsonPath("$.items[0].otto7d").value(1))
			.andExpect(jsonPath("$.items[0].costUsd").value(0.0422))
			.andExpect(jsonPath("$.items[0].ottoCostUsd").value(0.004))
			.andExpect(jsonPath("$.items[0].lastUsedAt").exists())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(body).doesNotContain(secret);
		String sessions = mvc.perform(get("/api/admin/ai-interview/sessions").param("q", member.email()).with(signedInAs(owner)))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(sessions).doesNotContain(secret);

		mvc.perform(get("/api/admin/ai-interview/members").param("q", member.email())
			.param("tier", "PRO")
			.with(signedInAs(owner))).andExpect(jsonPath("$.total").value(0));
		mvc.perform(get("/api/admin/ai-interview/members").param("q", member.email())
			.param("from", "2020-01-01")
			.param("to", "2020-01-31")
			.with(signedInAs(owner))).andExpect(jsonPath("$.total").value(0));
		mvc.perform(get("/api/admin/ai-interview/members").param("sort", "recent")
			.param("q", member.email())
			.with(signedInAs(owner))).andExpect(jsonPath("$.items[0].userId").value(member.id()));
		mvc.perform(get("/api/admin/ai-interview/members").param("sort", "name").with(signedInAs(owner)))
			.andExpect(status().isBadRequest());
	}

	// --- helpers -----------------------------------------------------------------------------------------------

	private void question(String slug) {
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_status, fm_access, level)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, null, 'free', 'junior')""", slug, "Câu " + slug,
				"Question " + slug, topic, topic, slug);
		jdbc.update("insert into content_reference (slug, lang, hash, body) values (?, 'vi', 'h', ?)", slug,
				"Reference of " + slug);
	}

	private String start(AppUser user) throws Exception {
		String body = mvc.perform(post("/api/ai-interview/sessions").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lang\":\"vi\",\"topic\":\"" + topic + "\"}"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return JsonPath.read(body, "$.id");
	}

	private void answer(AppUser user, String id, int position, String text) throws Exception {
		mvc.perform(post("/api/ai-interview/sessions/" + id + "/items/" + position + "/answer").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"answer\":\"" + text + "\"}")).andExpect(status().isOk());
	}

}
