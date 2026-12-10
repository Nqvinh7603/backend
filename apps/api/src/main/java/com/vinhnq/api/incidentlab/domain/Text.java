package com.vinhnq.api.incidentlab.domain;

/** A text in both site languages. Both are required (the catalog refuses a lab with a missing one). */
public record Text(String vi, String en) {

	public boolean complete() {
		return vi != null && !vi.isBlank() && en != null && !en.isBlank();
	}

}
