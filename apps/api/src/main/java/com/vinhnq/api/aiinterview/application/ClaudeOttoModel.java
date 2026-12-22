package com.vinhnq.api.aiinterview.application;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.http.StreamResponse;
import com.anthropic.errors.AnthropicIoException;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.helpers.MessageAccumulator;
import com.anthropic.models.messages.CacheControlEphemeral;
import com.anthropic.models.messages.ContentBlock;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.OutputConfig;
import com.anthropic.models.messages.RawMessageStreamEvent;
import com.anthropic.models.messages.StopReason;
import com.anthropic.models.messages.TextBlockParam;
import com.anthropic.models.messages.Usage;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.OttoPrompt;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Claude Haiku 5.5 over the official Java SDK, streaming. Adaptive thinking is on by default for this model, so the
 * request omits {@code thinking} and sets {@code output_config.effort} (low for chat); the conversation always ends
 * with a user turn (Haiku 5.5 rejects prefill) and sets no sampling parameters. No {@code fallbacks}: Haiku 5.5 has no
 * server-side fallback, a refusal is handled here. The fixed system prompt carries the cache breakpoint. Only text
 * deltas are forwarded (thinking blocks are skipped); stop_reason is checked before the text is trusted. Same key as
 * grading (ANTHROPIC_API_KEY), never logged; no user id or email is sent.
 */
@Component
@Slf4j
class ClaudeOttoModel implements OttoChatModel {

	private final OttoProperties props;

	private final AnthropicClient client;

	ClaudeOttoModel(AiProperties ai, OttoProperties props) {
		this.props = props;
		this.client = ai.hasKey()
				? AnthropicOkHttpClient.builder().apiKey(ai.apiKey()).maxRetries(2).timeout(props.timeout()).build()
				: null;
	}

	@Override
	public boolean configured() {
		return client != null;
	}

	@Override
	public ModelReply stream(OttoPrompt.Request request, Consumer<String> onText) {
		if (client == null) {
			return ModelReply.failed(props.model());
		}
		MessageAccumulator accumulator = MessageAccumulator.create();
		Measured measured = new Measured();
		try (StreamResponse<RawMessageStreamEvent> response = client.messages().createStreaming(params(request))) {
			response.stream().map(accumulator::accumulate).peek(measured::see).forEach(event -> event.contentBlockDelta()
				.flatMap(d -> d.delta().text())
				.ifPresent(t -> onText.accept(t.text())));
			return reply(accumulator.message(), props.model());
		}
		catch (AnthropicServiceException e) {
			log.warn("Otto: Claude API error {} (type {})", e.statusCode(), e.errorType().orElse(null));
		}
		catch (AnthropicIoException e) {
			log.warn("Otto: Claude network error: {}", e.getClass().getSimpleName());
		}
		catch (RuntimeException e) {
			// The client went away mid-stream (the SSE sink throws) or the stream broke: bill what was measured.
			log.info("Otto: stream stopped: {}", e.getClass().getSimpleName());
			return measured.reply(props.model());
		}
		// An API error mid-answer is billed for what was used, and stays a failure (not one of the member's questions).
		return measured.failed(props.model());
	}

	MessageCreateParams params(OttoPrompt.Request request) {
		MessageCreateParams.Builder b = MessageCreateParams.builder()
			.model(props.model())
			.maxTokens(props.maxTokens())
			.systemOfTextBlockParams(system(request))
			.outputConfig(OutputConfig.builder().effort(OutputConfig.Effort.of(props.effort())).build());
		for (OttoPrompt.Turn turn : request.history()) {
			if (turn.user()) {
				b.addUserMessage(OttoPrompt.wrap(turn.text()));
			}
			else {
				b.addAssistantMessage(turn.text());
			}
		}
		return b.addUserMessage(OttoPrompt.user(request)).build();
	}

	/**
	 * The fixed rules, then the site facts when there are any; the cache breakpoint sits on the last block, so both are
	 * cached together (the facts only change with a price, a quota or a launch).
	 */
	static List<TextBlockParam> system(OttoPrompt.Request request) {
		CacheControlEphemeral cache = CacheControlEphemeral.builder().build();
		if (request.facts() == null || request.facts().isBlank()) {
			return List.of(TextBlockParam.builder().text(OttoPrompt.SYSTEM).cacheControl(cache).build());
		}
		return List.of(TextBlockParam.builder().text(OttoPrompt.SYSTEM).build(),
				TextBlockParam.builder().text(OttoPrompt.facts(request.facts())).cacheControl(cache).build());
	}

	/** Branch on stop_reason before reading content (a refusal can come with empty or partial text). */
	static ModelReply reply(Message message, String model) {
		TokenUsage usage = usage(message.usage());
		String served = Optional.ofNullable(message.model()).map(m -> m.asString()).orElse(model);
		StopReason stop = message.stopReason().orElse(null);
		if (StopReason.REFUSAL.equals(stop)) {
			String category = message.stopDetails().flatMap(d -> d.category()).map(c -> c.asString()).orElse(null);
			return new ModelReply(ModelReply.Outcome.REFUSED, null, usage, category, served);
		}
		String text = text(message);
		if (!StopReason.END_TURN.equals(stop) || text.isBlank()) {
			return new ModelReply(ModelReply.Outcome.TRUNCATED, text, usage, null, served);
		}
		return new ModelReply(ModelReply.Outcome.OK, text, usage, null, served);
	}

	/**
	 * What a stream used so far. The accumulator only gives a message after {@code message_stop}, so a stream that ends
	 * early is billed from {@code message_start} (input tokens) and the text received (output, about 3 chars a token).
	 */
	static final class Measured {

		private static final int CHARS_PER_TOKEN = 3;

		private TokenUsage start;

		private final StringBuilder text = new StringBuilder();

		void see(RawMessageStreamEvent event) {
			event.messageStart().ifPresent(m -> start = usage(m.message().usage()));
			event.contentBlockDelta().flatMap(d -> d.delta().text()).ifPresent(t -> text.append(t.text()));
		}

		ModelReply reply(String model) {
			return start == null ? ModelReply.failed(model)
					: new ModelReply(ModelReply.Outcome.TRUNCATED, text.toString(), used(), null, model);
		}

		ModelReply failed(String model) {
			return start == null ? ModelReply.failed(model)
					: new ModelReply(ModelReply.Outcome.FAILED, null, used(), null, model);
		}

		private TokenUsage used() {
			long output = Math.max(start.output(), Math.ceilDiv(text.length(), CHARS_PER_TOKEN));
			return new TokenUsage(start.input(), output, start.cacheWrite(), start.cacheRead());
		}

	}

	private static String text(Message message) {
		return message.content()
			.stream()
			.map(ContentBlock::text)
			.flatMap(Optional::stream)
			.map(t -> t.text())
			.collect(Collectors.joining());
	}

	static TokenUsage usage(Usage u) {
		return new TokenUsage(u.inputTokens(), u.outputTokens(), u.cacheCreationInputTokens().orElse(0L),
				u.cacheReadInputTokens().orElse(0L));
	}

}
