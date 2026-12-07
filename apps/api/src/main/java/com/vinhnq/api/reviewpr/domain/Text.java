package com.vinhnq.api.reviewpr.domain;

/** The same text in both site languages; content missing either is rejected at load time. */
public record Text(String vi, String en) {

	public boolean complete() {
		return vi != null && !vi.isBlank() && en != null && !en.isBlank();
	}

}
