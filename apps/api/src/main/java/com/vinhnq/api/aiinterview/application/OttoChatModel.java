package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.OttoPrompt;
import java.util.function.Consumer;

/**
 * The model behind "Hỏi Otto" ({@link ClaudeOttoModel} in production; tests replace the bean with a stub, so CI never
 * calls the API). Streams text pieces to {@code onText} as they arrive; never throws for API errors (FAILED instead).
 * The returned {@link ModelReply#json()} is the whole answer text.
 */
public interface OttoChatModel {

	boolean configured();

	ModelReply stream(OttoPrompt.Request request, Consumer<String> onText);

}
