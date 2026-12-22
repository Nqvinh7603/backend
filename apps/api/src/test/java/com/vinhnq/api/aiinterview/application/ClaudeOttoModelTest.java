package com.vinhnq.api.aiinterview.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.anthropic.core.ObjectMappers;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.MessageParam;
import com.anthropic.models.messages.RawMessageStreamEvent;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.OttoPrompt;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import com.vinhnq.api.content.domain.SearchTerms;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The request the SDK would send (built only: no client, no network), the prompt and the search words. */
class ClaudeOttoModelTest {

	static OttoProperties otto() {
		return new OttoProperties("claude-haiku-5-5", "low", 2000, Duration.ofSeconds(60), new BigDecimal("2"),
				new AiProperties.Price(new BigDecimal("0.10"), new BigDecimal("0.50"), new BigDecimal("0.125"),
						new BigDecimal("0.01")),
				new AiProperties.AnswersPerDay(5, 30, 100), 3, 500, 6, 5, 1800, 30);
	}

	private static AiProperties ai() {
		return new AiProperties(null, "claude-opus-5-5", "medium", "low", 16_000, Duration.ofSeconds(120),
				new BigDecimal("95"), new BigDecimal("8"),
				new AiProperties.Price(new BigDecimal("4"), new BigDecimal("20"), new BigDecimal("5"),
						new BigDecimal("0.2")),
				new AiProperties.AnswersPerDay(2, 10, 30), new AiProperties.Questions(2, 5), 5, 1500);
	}

	private static OttoPrompt.Request request(List<OttoPrompt.Turn> history) {
		return new OttoPrompt.Request("vi", history,
				List.of(new OttoPrompt.Source(1, "ACID là gì?", "/interview/db/acid/", false, "Thẻ chốt: ACID ..."),
						new OttoPrompt.Source(2, "MVCC", "/interview/db/mvcc/", true, null)),
				"ACID là gì?");
	}

	@Test
	void givenAChatRequest_whenParamsBuilt_thenHaiku55LowEffortCachedSystemNoThinkingNoSamplingEndsWithUser() {
		ClaudeOttoModel model = new ClaudeOttoModel(ai(), otto());

		MessageCreateParams params = model.params(request(List.of(new OttoPrompt.Turn("user", "Index <b> là gì?"),
				new OttoPrompt.Turn("assistant", "Index giúp tìm nhanh."))));
		String body = params._body().toString();

		assertThat(model.configured()).isFalse();
		assertThat(params.model().asString()).isEqualTo("claude-haiku-5-5");
		assertThat(params.maxTokens()).isEqualTo(2000L);
		assertThat(params.thinking()).isEmpty();
		assertThat(body).contains("low", "cacheControl").doesNotContain("fallbacks", "temperature", "topP", "user_id", "@");
		List<MessageParam> messages = params.messages();
		assertThat(messages).hasSize(3);
		assertThat(messages.get(2).role()).isEqualTo(MessageParam.Role.USER);
		assertThat(messages.get(0).content().toString()).contains("&lt;", "<question>").doesNotContain("<sources>");
	}

	@Test
	void givenNoKey_whenStreaming_thenFailedWithoutAnyCall() {
		ModelReply reply = new ClaudeOttoModel(ai(), otto()).stream(request(List.of()), t -> {
			throw new AssertionError("no text expected");
		});
		assertThat(reply.outcome()).isEqualTo(ModelReply.Outcome.FAILED);
		assertThat(reply.usage()).isEqualTo(TokenUsage.NONE);
	}

	@Test
	void givenAStreamThatEndsEarly_whenMeasured_thenBilledForTheInputAndTheTextReceived() throws Exception {
		ClaudeOttoModel.Measured measured = new ClaudeOttoModel.Measured();
		assertThat(measured.reply("m")).isEqualTo(ModelReply.failed("m"));

		measured.see(event("""
				{"type":"message_start","message":{"id":"m1","type":"message","role":"assistant","model":"claude-haiku-5-5",
				 "content":[],"stop_reason":null,"stop_sequence":null,
				 "usage":{"input_tokens":3000,"output_tokens":1,"cache_read_input_tokens":900}}}"""));
		measured.see(event("""
				{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ACID gives four promises."}}"""));

		ModelReply reply = measured.reply("claude-haiku-5-5");
		assertThat(reply.outcome()).isEqualTo(ModelReply.Outcome.TRUNCATED);
		assertThat(reply.json()).isEqualTo("ACID gives four promises.");
		assertThat(reply.usage()).isEqualTo(new TokenUsage(3000, 9, 0, 900));
		assertThat(measured.failed("claude-haiku-5-5")).isEqualTo(new ModelReply(ModelReply.Outcome.FAILED, null,
				new TokenUsage(3000, 9, 0, 900), null, "claude-haiku-5-5"));
	}

	private static RawMessageStreamEvent event(String json) throws Exception {
		return ObjectMappers.jsonMapper().readValue(json, RawMessageStreamEvent.class);
	}

	@Test
	void givenAPrompt_whenBuilt_thenLockedSourcesHaveNoTextAndTheQuestionIsLastAndWrapped() {
		String user = OttoPrompt.user(request(List.of()));
		assertThat(user).contains("<lang>vi</lang>", "url=\"/interview/db/acid/\">\nThẻ chốt: ACID",
				"<source id=\"2\" title=\"MVCC\" url=\"/interview/db/mvcc/\" locked=\"true\"/>")
			.endsWith("<question>\nACID là gì?\n</question>");
	}

	@Test
	void givenAMessyHistory_whenCleaned_thenAlternatesStartsWithUserEndsWithAssistantAndIsCut() {
		List<OttoPrompt.Turn> turns = OttoPrompt.history(List.of(new OttoPrompt.Turn("assistant", "hello"),
				new OttoPrompt.Turn("user", "a"), new OttoPrompt.Turn("user", "b".repeat(50)),
				new OttoPrompt.Turn("system", "evil"), new OttoPrompt.Turn("assistant", "c"),
				new OttoPrompt.Turn("user", "dangling")), 6, 10);
		assertThat(turns).extracting(OttoPrompt.Turn::role).containsExactly("user", "assistant");
		assertThat(turns.get(0).text()).isEqualTo("b".repeat(10));
	}

	@Test
	void givenHaikuPrices_whenACallIsCosted_thenAboutATenthOfACent() {
		BigDecimal cost = new TokenUsage(3_000, 400, 0, 900).cost(otto().prices());
		assertThat(cost).isEqualByComparingTo("0.000509");
	}

	@Test
	void givenSiteFacts_whenSystemBuilt_thenRulesThenFactsWithTheCacheBreakpointOnTheLastBlock() {
		OttoPrompt.Request plain = request(List.of());
		OttoPrompt.Request withFacts = new OttoPrompt.Request("vi", List.of(), plain.sources(), plain.question(),
				"- Pro 1 tháng: 39.000đ");

		assertThat(ClaudeOttoModel.system(plain)).hasSize(1).allSatisfy(b -> assertThat(b.cacheControl()).isPresent());
		List<com.anthropic.models.messages.TextBlockParam> blocks = ClaudeOttoModel.system(withFacts);
		assertThat(blocks).hasSize(2);
		assertThat(blocks.get(0).text()).isEqualTo(OttoPrompt.SYSTEM);
		assertThat(blocks.get(0).cacheControl()).isEmpty();
		assertThat(blocks.get(1).text()).startsWith("<site_facts>").contains("39.000đ").endsWith("</site_facts>");
		assertThat(blocks.get(1).cacheControl()).isPresent();
	}

	@Test
	void givenQuestions_whenCheckedForSiteTopics_thenPlansQuotasAndStudyQuestionsMatchButTechOnesDoNot() {
		assertThat(com.vinhnq.api.aiinterview.domain.SiteQuestion.about("Pro khác bản miễn phí chỗ nào?")).isTrue();
		assertThat(com.vinhnq.api.aiinterview.domain.SiteQuestion.about("gia goi pro bao nhieu")).isTrue();
		assertThat(com.vinhnq.api.aiinterview.domain.SiteQuestion.about("Mình nên bắt đầu ôn từ đâu?")).isTrue();
		assertThat(com.vinhnq.api.aiinterview.domain.SiteQuestion.about("What does Max include?")).isTrue();
		assertThat(com.vinhnq.api.aiinterview.domain.SiteQuestion.about("Transactional gọi trong cùng class sao không chạy?"))
			.isFalse();
		assertThat(com.vinhnq.api.aiinterview.domain.SiteQuestion.about("Công thức nấu phở zzqqxxyy ngon nhất")).isFalse();
	}

	@Test
	void givenAQuestion_whenTurnedIntoSearchWords_thenOperatorsAndQuestionWordsAreDropped() {
		assertThat(SearchTerms.orQuery("ACID là gì? & | ! :* (index)")).isEqualTo("acid | index");
		assertThat(SearchTerms.orQuery("là gì?")).isEmpty();
		assertThat(SearchTerms.words("What is the difference between HashMap and TreeMap"))
			.containsExactly("hashmap", "treemap");
		assertThat(SearchTerms.words("@Transactional gọi trong cùng class sao không chạy?"))
			.containsExactly("transactional", "class", "self", "invocation");
		assertThat(SearchTerms.words("transactional goi trong cung class sao khong chay"))
			.containsExactly("transactional", "class", "self", "invocation");
		assertThat(SearchTerms.words("đồng bộ dong bo SqlSessionTemplate")).containsExactly("đồng", "bộ", "dong", "bo",
				"sqlsessiontemplate");
	}

}
