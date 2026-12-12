package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.GradingPrompt;
import com.vinhnq.api.aiinterview.domain.ModelReply;

/**
 * The model that grades an answer ({@link ClaudeGradingModel} in production; tests replace the bean with a stub, so CI
 * never calls the API). Implementations never throw for API errors: they return {@link ModelReply.Outcome#FAILED}.
 */
public interface GradingModel {

	/** Whether an API key is set (otherwise the feature reports "not configured" and never calls). */
	boolean configured();

	ModelReply grade(GradingPrompt.Request request, String effort);

}
