package com.vinhnq.api.dossier.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;

/** The 64 KB cap also holds for bodies without Content-Length (chunked), which the request filters cannot see. */
class DossierContentTest {

	@Test
	void givenDocumentJustOver64Kb_whenWrapped_thenTooLarge() {
		String json = "{\"v\":1,\"pad\":\"" + "é".repeat(DossierLimits.MAX_BYTES / 2) + "\"}";
		assertThatThrownBy(() -> new DossierContent(json, List.of(), 0, 0, 0, 0))
			.isInstanceOf(DossierTooLargeException.class);
	}

	@Test
	void givenPitchWordsOutOfRange_whenWrapped_thenClamped() {
		assertThat(new DossierContent("{\"v\":1}", List.of(), 0, 0, 0, 99_999).pitchWords())
			.isEqualTo(DossierLimits.PITCH_WORDS_MAX);
		assertThat(new DossierContent("{\"v\":1}", List.of(), 0, 0, 0, -3).pitchWords()).isZero();
	}

}
