package com.vinhnq.api.dossier.domain;

import java.time.Instant;
import java.util.List;

/** Read models of the dossier module. */
public final class DossierViews {

	/** One row of the list page: summary columns only, never the JSON. */
	public record DossierSummary(long id, String title, List<String> stack, int storyFilled, int answeredOk,
			int answeredNo, int pitchWords, long version, Instant createdAt, Instant updatedAt, boolean readOnly) {

		public DossierSummary withReadOnly(boolean value) {
			return new DossierSummary(id, title, stack, storyFilled, answeredOk, answeredNo, pitchWords, version,
					createdAt, updatedAt, value);
		}

	}

	/** One dossier with its document ({@code data} is raw JSON text, sent to the client as JSON). */
	public record Dossier(long id, String title, String data, long version, Instant createdAt, Instant updatedAt,
			boolean readOnly) {

		public Dossier withReadOnly(boolean value) {
			return new Dossier(id, title, data, version, createdAt, updatedAt, value);
		}

	}

	/** The list plus what the member may still do: {@code limit} is 1 without Pro, 20 with. */
	public record DossierList(List<DossierSummary> items, int limit, boolean pro) {
	}

	/** Result of a save under optimistic locking. */
	public sealed interface SaveOutcome {

		record Saved(Dossier current) implements SaveOutcome {
		}

		/** Someone (another tab or device) saved first; {@code current} is what is stored now. */
		record Conflict(Dossier current) implements SaveOutcome {
		}

	}

	private DossierViews() {
	}

}
