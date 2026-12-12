package com.vinhnq.api.aiinterview.application;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.JsonValue;
import com.anthropic.errors.AnthropicIoException;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.errors.RateLimitException;
import com.anthropic.models.beta.messages.BetaCacheControlEphemeral;
import com.anthropic.models.beta.messages.BetaContentBlock;
import com.anthropic.models.beta.messages.BetaJsonOutputFormat;
import com.anthropic.models.beta.messages.BetaMessage;
import com.anthropic.models.beta.messages.BetaOutputConfig;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.BetaTextBlockParam;
import com.anthropic.models.beta.messages.BetaUsage;
import com.anthropic.models.beta.messages.MessageCreateParams;
import com.vinhnq.api.aiinterview.domain.GradingPrompt;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import java.util.List;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Claude Opus 5.5 over the official Java SDK, on the beta Messages endpoint (needed for server-side refusal fallbacks,
 * {@code fallbacks: "default"} under {@code server-side-fallback-2026-07-01}). Thinking is always on for this model,
 * so the request omits {@code thinking} and sets {@code output_config.effort}; the reply is forced into the grading
 * JSON schema ({@code output_config.format}); the stable system prompt carries a cache breakpoint. 429 / 5xx /
 * network errors are retried by the SDK (2 retries, backoff); what still fails comes back as FAILED, classified by
 * the SDK's typed exceptions. The API key is read once from config (ANTHROPIC_API_KEY) and never logged.
 */
@Component
@Slf4j
class ClaudeGradingModel implements GradingModel {

	static final String FALLBACK_BETA = "server-side-fallback-2026-07-01";

	private final AiProperties props;

	private final AnthropicClient client;

	ClaudeGradingModel(AiProperties props) {
		this.props = props;
		this.client = props.hasKey()
				? AnthropicOkHttpClient.builder().apiKey(props.apiKey()).maxRetries(2).timeout(props.timeout()).build()
				: null;
	}

	@Override
	public boolean configured() {
		return client != null;
	}

	@Override
	public ModelReply grade(GradingPrompt.Request request, String effort) {
		if (client == null) {
			return ModelReply.failed(props.model());
		}
		try {
			BetaMessage message = client.beta().messages().create(params(request, effort));
			return reply(message, props.model());
		}
		catch (RateLimitException e) {
			log.warn("Claude rate limited after retries (type {})", e.errorType().orElse(null));
		}
		catch (AnthropicServiceException e) {
			log.warn("Claude API error {} (type {})", e.statusCode(), e.errorType().orElse(null));
		}
		catch (AnthropicIoException e) {
			log.warn("Claude network error: {}", e.getClass().getSimpleName());
		}
		return ModelReply.failed(props.model());
	}

	MessageCreateParams params(GradingPrompt.Request request, String effort) {
		BetaJsonOutputFormat.Schema.Builder schema = BetaJsonOutputFormat.Schema.builder();
		GradingPrompt.schema().forEach((k, v) -> schema.putAdditionalProperty(k, JsonValue.from(v)));
		return MessageCreateParams.builder()
			.model(props.model())
			.maxTokens(props.maxTokens())
			.addBeta(FALLBACK_BETA)
			.fallbacksDefault()
			.systemOfBetaTextBlockParams(List.of(BetaTextBlockParam.builder()
				.text(GradingPrompt.SYSTEM)
				.cacheControl(BetaCacheControlEphemeral.builder().build())
				.build()))
			.outputConfig(BetaOutputConfig.builder()
				.effort(BetaOutputConfig.Effort.of(effort))
				.format(BetaJsonOutputFormat.builder().schema(schema.build()).build())
				.build())
			.addUserMessage(GradingPrompt.user(request))
			.build();
	}

	/** Branch on stop_reason before reading content (a refusal can come with empty or partial content). */
	static ModelReply reply(BetaMessage message, String model) {
		TokenUsage usage = usage(message.usage());
		String served = message.model().asString();
		BetaStopReason stop = message.stopReason().orElse(null);
		if (BetaStopReason.REFUSAL.equals(stop)) {
			String category = message.stopDetails().flatMap(d -> d.category()).map(c -> c.asString()).orElse(null);
			return new ModelReply(ModelReply.Outcome.REFUSED, null, usage, category, served);
		}
		if (!BetaStopReason.END_TURN.equals(stop)) {
			return new ModelReply(ModelReply.Outcome.TRUNCATED, null, usage, null, served);
		}
		String text = message.content()
			.stream()
			.map(BetaContentBlock::text)
			.flatMap(java.util.Optional::stream)
			.map(t -> t.text())
			.collect(Collectors.joining());
		return new ModelReply(ModelReply.Outcome.OK, text, usage, null, served == null ? model : served);
	}

	/** Per-attempt usage when a fallback ran ({@code usage.iterations}), else the top-level usage. */
	static TokenUsage usage(BetaUsage u) {
		List<BetaUsage.Iteration> iterations = u.iterations().orElse(List.of());
		if (!iterations.isEmpty()) {
			return iterations.stream()
				.map(i -> new TokenUsage(i.inputTokens(), i.outputTokens(), i.cacheCreationInputTokens(),
						i.cacheReadInputTokens()))
				.reduce(TokenUsage.NONE, TokenUsage::plus);
		}
		return new TokenUsage(u.inputTokens(), u.outputTokens(), u.cacheCreationInputTokens().orElse(0L),
				u.cacheReadInputTokens().orElse(0L));
	}

}
