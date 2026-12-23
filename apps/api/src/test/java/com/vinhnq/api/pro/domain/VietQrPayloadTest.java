package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.Map;
import java.util.Random;
import org.junit.jupiter.api.Test;

class VietQrPayloadTest {

	/** Synthetic static VietQR (fake account 0123456789 at BIN 971025), CRC computed independently. */
	static final String BASE = "00020101021138540010A00000072701240006971025011001234567890208QRIBFTTA53037045802VN63043846";

	@Test
	void givenTheStandardCheckString_whenCrc16_thenCcittFalseVector() {
		assertThat(VietQrPayload.crc16("123456789")).isEqualTo("29B1");
	}

	@Test
	void givenStaticPayload_whenBuildingForAnOrder_thenDynamicWithAmountMemoAndFreshCrc() {
		String payload = VietQrPayload.forOrder(BASE, 79_000, "SR7F3K2");

		// Independently computed (Python) for the same inputs.
		assertThat(payload).isEqualTo(
				"00020101021238540010A00000072701240006971025011001234567890208QRIBFTTA53037045405790005802VN62110807SR7F3K263048CB1");
		Map<String, String> tags = VietQrPayload.parse(payload);
		assertThat(tags).containsEntry("01", "12").containsEntry("54", "79000").containsEntry("53", "704")
			.containsEntry("58", "VN");
		assertThat(VietQrPayload.tlv(tags.get("62"))).containsEntry("08", "SR7F3K2");
		assertThat(VietQrPayload.tlv(tags.get("38"))).containsEntry("00", VietQrPayload.NAPAS_GUID);
	}

	@Test
	void givenAPayloadThatAlreadyHasAmountAndAdditionalData_whenRebuilt_thenReplacedAndOtherSubTagsKept() {
		// The static base with an old amount (54) and a 62 holding a terminal label (07) besides an old memo (08).
		String body = BASE.substring(0, BASE.indexOf("5303")) + "5303704" + "54041000" + "5802VN" + "6216" + "0705ABCDE"
				+ "0803OLD" + "6304";
		String base = body + VietQrPayload.crc16(body);

		Map<String, String> tags = VietQrPayload.parse(VietQrPayload.forOrder(base, 199_000, "SRABCDE"));
		assertThat(tags.get("54")).isEqualTo("199000");
		assertThat(VietQrPayload.tlv(tags.get("62"))).containsEntry("08", "SRABCDE").containsEntry("07", "ABCDE");
	}

	@Test
	void givenBrokenPayloads_whenParsed_thenRejected() {
		assertThatThrownBy(() -> VietQrPayload.parse(BASE.substring(0, BASE.length() - 1) + "7"))
			.hasMessageContaining("CRC");
		String noGuid = BASE.replace("A000000727", "A000000999");
		String fixed = noGuid.substring(0, noGuid.length() - 4) + VietQrPayload.crc16(noGuid.substring(0, noGuid.length() - 4));
		assertThatThrownBy(() -> VietQrPayload.parse(fixed)).hasMessageContaining("NAPAS");
		assertThatThrownBy(() -> VietQrPayload.parse("")).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> VietQrPayload.forOrder(BASE, 0, "SR7F3K2")).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> VietQrPayload.forOrder(BASE, 1000, "bad/memo")).isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void givenRandomCodes_thenSevenCharsWithoutLookAlikes() {
		Random random = new Random(42);
		for (int i = 0; i < 1000; i++) {
			String code = MemoCode.generate(random);
			assertThat(code).hasSize(7).startsWith("SR").doesNotContain("0", "O", "1", "I", "L");
			assertThat(MemoCode.isWellFormed(code)).isTrue();
		}
		assertThat(MemoCode.isWellFormed("SR0O1IL")).isFalse();
	}

	@Test
	void givenPromo_thenAppliesOnlyToItsPlanWhileActiveUnderCapAndBeforeEnd() {
		LocalDate today = LocalDate.of(2026, 11, 26);
		assertThat(new Promo("PRO_3M", 49000, 100, null, null, true, 99).appliesTo("PRO_3M", today)).isTrue();
		assertThat(new Promo("PRO_3M", 49000, 100, null, null, true, 100).appliesTo("PRO_3M", today)).isFalse();
		assertThat(new Promo("PRO_3M", 49000, 100, null, null, true, 0).appliesTo("PRO_12M", today)).isFalse();
		assertThat(new Promo("PRO_3M", 49000, 100, null, null, false, 0).appliesTo("PRO_3M", today)).isFalse();
		assertThat(new Promo("PRO_3M", 49000, 100, null, today, true, 0).appliesTo("PRO_3M", today)).isTrue();
		assertThat(new Promo("PRO_3M", 49000, 100, null, today.minusDays(1), true, 0).appliesTo("PRO_3M", today)).isFalse();
	}

	@Test
	void givenProfileUrls_thenRequiredAndOnlyLinkedInOrGitHub() {
		assertThat(ProRules.profileUrl("https://github.com/nam")).isEqualTo("https://github.com/nam");
		assertThat(ProRules.profileUrl("https://www.linkedin.com/in/nam")).isNotNull();
		assertThat(ProRules.profileUrl("https://vn.linkedin.com/in/nam")).isEqualTo("https://vn.linkedin.com/in/nam");
		assertThatThrownBy(() -> ProRules.profileUrl("  ")).hasMessageContaining("required");
		assertThatThrownBy(() -> ProRules.profileUrl("https://evil.com/github.com")).hasMessageContaining("LinkedIn");
		assertThatThrownBy(() -> ProRules.profileUrl("https://evil-linkedin.com/in/nam")).hasMessageContaining("LinkedIn");
		assertThatThrownBy(() -> ProRules.profileUrl("javascript:alert(1)")).hasMessageContaining("LinkedIn");
	}

}
