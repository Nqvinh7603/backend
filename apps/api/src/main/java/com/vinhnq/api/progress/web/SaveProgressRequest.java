package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.domain.InvalidProgressException;
import com.vinhnq.api.progress.domain.ProgressDocument;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import tools.jackson.databind.JsonNode;

record SaveProgressRequest(@NotNull @PositiveOrZero Long baseVersion, @NotNull JsonNode data) {

	/** Checks the Store shape we rely on ({@code version: 1}, an object) and wraps it for saving. */
	ProgressDocument toDocument() {
		if (!data.isObject()) {
			throw new InvalidProgressException("data must be a JSON object");
		}
		JsonNode version = data.get("version");
		if (version == null || !version.isIntegralNumber()
				|| version.longValue() != ProgressDocument.SUPPORTED_STORE_VERSION) {
			throw new InvalidProgressException("data.version must be " + ProgressDocument.SUPPORTED_STORE_VERSION);
		}
		return new ProgressDocument(data.toString());
	}

}
