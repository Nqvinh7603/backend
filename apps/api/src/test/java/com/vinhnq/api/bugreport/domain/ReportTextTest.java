package com.vinhnq.api.bugreport.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.List;
import org.junit.jupiter.api.Test;

class ReportTextTest {

	@Test
	void givenAbsoluteUrlWithSecrets_whenCleaningPage_thenPathAndSafeParamsOnly() {
		assertThat(ReportText.pagePath("https://steelreed.com/en/posts/?q=kafka&reset_token=x&code=1&page=2#h"))
			.isEqualTo("/en/posts/?q=kafka&page=2");
		assertThat(ReportText.pagePath("/me/?email=a%40b.co")).isEqualTo("/me/");
		assertThat(ReportText.pagePath("/x/?ref=abcdefghijklmnopqrstuvwxyz0123")).isEqualTo("/x/");
		assertThat(ReportText.pagePath("/x/?bad=%zz")).isEqualTo("/x/");
	}

	@Test
	void givenNotAPath_whenCleaningPage_thenNull() {
		assertThat(ReportText.pagePath("javascript:alert(1)")).isNull();
		assertThat(ReportText.pagePath("//evil.example/x")).isNull();
		assertThat(ReportText.pagePath("  ")).isNull();
	}

	@Test
	void givenConsoleErrors_whenCleaning_thenScrubbedOneLineCutAndAtMostFive() {
		List<String> cleaned = ReportText.consoleErrors(List.of("Error for a@b.com\nat line 3", "x".repeat(500), "3",
				"4", "5", "6"));
		assertThat(cleaned).hasSize(5);
		assertThat(cleaned.getFirst()).isEqualTo("Error for [email] at line 3");
		assertThat(cleaned.get(1)).isEqualTo("[token]");
	}

	@Test
	void givenEmails_whenCleaning_thenLowerCasedOrRejected() {
		assertThat(ReportText.email(" Me@Example.COM ")).isEqualTo("me@example.com");
		assertThat(ReportText.email("")).isNull();
		assertThatThrownBy(() -> ReportText.email("nope")).isInstanceOf(InvalidInputException.class);
	}

	@Test
	void givenLocaleAndViewport_whenCleaning_thenOnlyExpectedShapes() {
		assertThat(ReportText.locale("en-US")).isEqualTo("en-US");
		assertThat(ReportText.locale("<script>")).isNull();
		assertThat(ReportText.viewport("390x844")).isEqualTo("390x844");
		assertThat(ReportText.viewport("huge")).isNull();
	}

	@Test
	void givenJpegWithExifAndComment_whenParsing_thenSegmentsDroppedAndImageKept() {
		byte[] jpeg = { (byte) 0xff, (byte) 0xd8, (byte) 0xff, (byte) 0xe0, 0, 4, 'J', 'F', (byte) 0xff, (byte) 0xe1, 0,
				6, 'E', 'x', 'i', 'f', (byte) 0xff, (byte) 0xfe, 0, 4, 'h', 'i', (byte) 0xff, (byte) 0xda, 0, 2, 1, 2, 3,
				(byte) 0xff, (byte) 0xd9 };
		Screenshot shot = ScreenshotImage.of(jpeg);
		assertThat(shot.contentType()).isEqualTo("image/jpeg");
		assertThat(shot.bytes()).containsExactly((byte) 0xff, (byte) 0xd8, (byte) 0xff, (byte) 0xe0, 0, 4, 'J', 'F',
				(byte) 0xff, (byte) 0xda, 0, 2, 1, 2, 3, (byte) 0xff, (byte) 0xd9);
	}

	@Test
	void givenWrongOrHugeImages_whenParsing_thenRejected() {
		assertThatThrownBy(() -> ScreenshotImage.of("GIF89a....".getBytes())).isInstanceOf(InvalidInputException.class);
		assertThatThrownBy(() -> ScreenshotImage.of(new byte[BugReportLimits.SCREENSHOT_MAX_BYTES + 1]))
			.isInstanceOf(InvalidInputException.class);
		assertThatThrownBy(() -> ScreenshotImage.parse("@@not base64@@")).isInstanceOf(InvalidInputException.class);
		assertThat(ScreenshotImage.parse(" ")).isNull();
	}

}
