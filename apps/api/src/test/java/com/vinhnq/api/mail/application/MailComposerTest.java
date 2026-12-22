package com.vinhnq.api.mail.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.NewPostMail;
import com.vinhnq.api.mail.domain.ReengageMail;
import com.vinhnq.api.shared.config.AppProperties;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;

/**
 * Renders every email in both languages without Spring. Each rendering is also written to
 * {@code src/test/resources/mail-preview/} (gitignored) so it can be opened or screenshotted.
 */
class MailComposerTest {

	private static final String BASE = "https://backend.vinhnq.com";

	private static final Path PREVIEW_DIR = Path.of("src/test/resources/mail-preview");

	private final MailComposer composer = new MailComposer(new MailRenderer(),
			new AppProperties(BASE + "/", true, List.of()));

	@Test
	void givenVietnameseVerification_whenRendering_thenSharedLayoutWithLogoButtonFallbackAndTextPart() {
		String link = BASE + "/api/auth/verify?token=abc";
		MailMessage m = composer.verifyEmail(MailLocale.VI, "a@example.com", "Nguyễn Văn A", link,
				Duration.ofHours(24));
		snapshot("verify-email.vi", m);

		assertThat(m.kind()).isEqualTo(MailKinds.VERIFY_EMAIL);
		assertThat(m.subject()).isEqualTo("Xác nhận email cho SteelReed");
		assertThat(m.html()).startsWith("<!DOCTYPE html>")
			.contains("<html lang=\"vi\"")
			.contains("<meta charset=\"utf-8\">")
			.contains("name=\"color-scheme\" content=\"light dark\"")
			.contains("src=\"" + BASE + "/email/logo@2x.png\"")
			.contains("Chào Nguyễn Văn A,")
			.contains("href=\"" + BASE + "/api/auth/verify?token=abc\"")
			.contains(">Xác nhận email</a>")
			.contains("bgcolor=\"#1e40af\"")
			.contains("Liên kết hết hạn sau 24 giờ")
			.contains("Nút không bấm được?")
			.contains("vừa được dùng để đăng ký")
			.contains("max-width:600px")
			.doesNotContain(" th:").doesNotContain("xmlns:th")
			.doesNotContain("Tắt email nhắc ôn");
		assertThat(m.text()).contains("Xác nhận email của bạn")
			.contains("Chào Nguyễn Văn A,")
			.contains(link)
			.contains("24 giờ")
			.doesNotContain("<");
		assertThat(m.listUnsubscribe()).isNull();
	}

	@Test
	void givenEnglishLocale_whenRenderingEachTransactionalMail_thenEnglishCopyAndLangEn() {
		MailMessage verify = composer.verifyEmail(MailLocale.EN, "a@example.com", null, BASE + "/v",
				Duration.ofHours(24));
		MailMessage reset = composer.resetPassword(MailLocale.EN, "a@example.com", "Ann", BASE + "/r",
				Duration.ofMinutes(30));
		MailMessage invite = composer.invite(MailLocale.EN, "a@example.com", "Vinh", "Editor", BASE + "/invite/x",
				Duration.ofDays(7));
		snapshot("verify-email.en", verify);
		snapshot("reset-password.en", reset);
		snapshot("invite.en", invite);

		assertThat(verify.html()).contains("<html lang=\"en\"").contains("Hi there,").contains("expires in 24 hours");
		assertThat(reset.subject()).isEqualTo("Reset your SteelReed password");
		assertThat(reset.html()).contains("Choose a new password").contains("expires in 30 minutes");
		assertThat(invite.subject()).isEqualTo("You're invited to SteelReed");
		assertThat(invite.html()).contains("Vinh invited you to join SteelReed as Editor.")
			.contains("expires in 7 days")
			.contains("because Vinh invited this address");
		assertThat(invite.text()).contains("as Editor").contains(BASE + "/invite/x");
	}

	@Test
	void givenVietnameseResetAndInvite_whenRendering_thenDiacriticsSurviveAndDefaultsApply() {
		MailMessage reset = composer.resetPassword(MailLocale.VI, "a@example.com", "Trần Thị B", BASE + "/r",
				Duration.ofMinutes(30));
		MailMessage invite = composer.invite(MailLocale.VI, "a@example.com", " ", "Biên tập viên", BASE + "/i",
				Duration.ofDays(7));
		snapshot("reset-password.vi", reset);
		snapshot("invite.vi", invite);

		assertThat(reset.html()).contains("Đặt lại mật khẩu").contains("hết hạn sau 30 phút");
		assertThat(invite.subject()).isEqualTo("Lời mời tham gia SteelReed");
		assertThat(invite.html()).contains("Quản trị viên mời bạn tham gia SteelReed với vai trò Biên tập viên.");
	}

	@Test
	void givenUserSuppliedValues_whenRendering_thenHtmlEscapedButTextPlain() {
		MailMessage m = composer.invite(MailLocale.VI, "a@example.com", "<script>alert(1)</script>", "R&D",
				BASE + "/i?a=1&b=2", Duration.ofDays(7));

		assertThat(m.html()).doesNotContain("<script>").contains("&lt;script&gt;").contains("R&amp;D")
			.contains("href=\"" + BASE + "/i?a=1&amp;b=2\"");
		assertThat(m.text()).contains("<script>alert(1)</script>").contains("R&D");
	}

	@Test
	void givenNewPost_whenRendering_thenCoverTitleCtaUnsubscribeFooterAndOneClickHeader() {
		NewPostMail post = new NewPostMail("Kafka: exactly-once có thật không?",
				"Idempotent producer, transaction và những gì broker thật sự đảm bảo.", BASE + "/posts/kafka-eos/",
				BASE + "/email/covers/kafka.jpg", BASE + "/email/covers/kafka-dark.jpg");
		MailMessage vi = composer.newPost(MailLocale.VI, "a@example.com", post, BASE + "/unsubscribe/?token=t",
				BASE + "/api/newsletter/unsubscribe?token=t");
		MailMessage en = composer.newPost(MailLocale.EN, "a@example.com",
				new NewPostMail("Does exactly-once exist?", "", BASE + "/en/posts/kafka-eos/", null, null),
				BASE + "/en/unsubscribe/?token=t", BASE + "/api/newsletter/unsubscribe?token=t");
		snapshot("new-post.vi", vi);
		snapshot("new-post.en", en);

		assertThat(vi.kind()).isEqualTo(MailKinds.NEW_POST);
		assertThat(vi.subject()).isEqualTo("Bài mới: Kafka: exactly-once có thật không?");
		assertThat(vi.html()).contains("src=\"" + BASE + "/email/covers/kafka.jpg\"")
			.contains("src=\"" + BASE + "/email/covers/kafka-dark.jpg\"")
			.contains("Bài mới trên SteelReed")
			.contains(">Đọc bài</a>")
			.contains("href=\"" + BASE + "/posts/kafka-eos/\"")
			.contains("href=\"" + BASE + "/unsubscribe/?token=t\"")
			.contains("Tắt email nhắc ôn, bài mới và ưu đãi")
			.contains("href=\"" + BASE + "/me/\"")
			.contains("Nhận email khi có bài mới");
		assertThat(vi.text()).contains(BASE + "/unsubscribe/?token=t").contains(BASE + "/posts/kafka-eos/");
		assertThat(vi.listUnsubscribe()).isEqualTo(BASE + "/api/newsletter/unsubscribe?token=t");
		assertThat(en.html()).contains("<html lang=\"en\"")
			.contains("Read the post")
			.contains("Turn off reminder, new-post and offer emails")
			.contains("href=\"" + BASE + "/en/me/\"")
			.doesNotContain("/email/covers/");
	}

	@Test
	void givenReengagement_whenRenderingBothLocales_thenQuestionHookRefLinkStepTrialAndMarketingUnsubscribe() {
		String q = "/interview/transactions/transactional-self-invocation-rollback-rules/?ref=email-reengage";
		MailMessage vi = composer.reengage(MailLocale.VI, "a@example.com", new ReengageMail(BASE + q, "answer", 3),
				BASE + "/unsubscribe/?token=t", BASE + "/api/newsletter/unsubscribe?token=t");
		MailMessage en = composer.reengage(MailLocale.EN, "a@example.com", new ReengageMail(BASE + "/en" + q, null, 3),
				BASE + "/en/unsubscribe/?token=t", BASE + "/api/newsletter/unsubscribe?token=t");
		snapshot("reengage.vi", vi);
		snapshot("reengage.en", en);

		assertThat(vi.kind()).isEqualTo(MailKinds.REENGAGE);
		assertThat(vi.subject()).isEqualTo("Gọi this.save() trong cùng class thì @Transactional có chạy không?");
		assertThat(vi.html()).contains("<html lang=\"vi\"")
			.contains("Method A gọi this.save() ngay trong cùng class")
			.contains("href=\"" + BASE + q + "\"")
			.contains(">Xem đáp án</a>")
			.contains("Bước bạn chưa làm: trả lời 1 câu phỏng vấn")
			.contains("Mỗi ngày bạn có 3 lượt dùng thử Pro miễn phí")
			.contains("href=\"" + BASE + "/unsubscribe/?token=t\"")
			.contains("Tắt email nhắc ôn, bài mới và ưu đãi")
			.contains("chỉ gửi một lần")
			.doesNotContain(" th:")
			.doesNotContain("Vinh");
		assertThat(vi.text()).contains(BASE + q)
			.contains("Bước bạn chưa làm")
			.contains("Tắt email nhắc ôn, bài mới và ưu đãi: " + BASE + "/unsubscribe/?token=t")
			.doesNotContain("<");
		assertThat(vi.listUnsubscribe()).isEqualTo(BASE + "/api/newsletter/unsubscribe?token=t");

		assertThat(en.subject()).isEqualTo("Calling this.save() in the same class: does @Transactional still apply?");
		assertThat(en.html()).contains("<html lang=\"en\"")
			.contains("Does the write run inside a transaction?")
			.contains("href=\"" + BASE + "/en" + q + "\"")
			.contains(">See the answer</a>")
			.contains("Every day you get 3 free Pro trial uses")
			.contains("Turn off reminder, new-post and offer emails")
			.doesNotContain("A step you have not done yet")
			.doesNotContain("Vinh");
		assertThat(en.text()).doesNotContain("A step you have not done yet").contains(BASE + "/en" + q);
	}

	@Test
	void givenEnglishProGrant_whenRendering_thenPluralRules_quoteEscaped_andNoQuoteWhenAbsent() {
		MailMessage gift = composer.quotedNotice(MailKinds.PRO_GRANTED, "proGranted.new", MailLocale.EN,
				"a@example.com", "Ann", "/interview/", List.of(),
				composer.text("proGranted.message", MailLocale.EN, "Thanks <3 & welcome"), 1, "14/12/2026");
		MailMessage extend = composer.quotedNotice(MailKinds.PRO_GRANTED, "proGranted.extend", MailLocale.EN,
				"a@example.com", "Ann", "/me/", List.of(), null, 7, "20/12/2026", "27/12/2026");
		snapshot("pro-granted.new.en", gift);
		snapshot("pro-granted.extend.en", extend);

		assertThat(gift.subject()).isEqualTo("SteelReed gives you 1 day of Pro");
		assertThat(gift.html()).contains("A note from SteelReed: Thanks &lt;3 &amp; welcome")
			.contains("href=\"" + BASE + "/en/interview/\"");
		assertThat(extend.subject()).isEqualTo("7 days added to your Pro");
		assertThat(extend.html()).contains("moved from 20/12/2026 to 27/12/2026")
			.contains("need to do anything")
			.doesNotContain("A note from SteelReed");
	}

	@Test
	void givenDiscordLines_whenRenderingPaidGrantedAndExpiring_thenBothLanguagesHaveThem() {
		for (MailLocale locale : List.of(MailLocale.VI, MailLocale.EN)) {
			String join = composer.text("proDiscord.join", locale);
			String leave = composer.text("proDiscord.leave", locale);
			assertThat(join).contains("discord.gg/SxdnzMqgVD").doesNotContain("proDiscord");
			assertThat(leave).contains("Discord").doesNotContain("proDiscord");
			MailMessage paid = composer.notice(MailKinds.PRO_PAYMENT_CONFIRMED, "proPaid", locale, "a@example.com",
					"Ann", "/interview/", List.of(join), "Pro 3", "14/12/2026", "SR1");
			MailMessage granted = composer.quotedNotice(MailKinds.PRO_GRANTED, "proGranted.new", locale,
					"a@example.com", "Ann", "/interview/", List.of(join), null, 7, "14/12/2026");
			MailMessage expiring = composer.notice(MailKinds.PRO_EXPIRING, "proExpiring", locale, "a@example.com",
					"Ann", "/pro/", List.of(leave), "14/12/2026");
			snapshot("pro-paid." + locale.tag(), paid);
			snapshot("pro-expiring." + locale.tag(), expiring);
			assertThat(paid.html()).contains(join);
			assertThat(paid.text()).contains(join);
			assertThat(granted.html()).contains(join);
			assertThat(expiring.html()).contains(leave);
			assertThat(expiring.text()).contains(leave);
		}
		assertThat(composer.text("proDiscord.join", MailLocale.VI))
			.isEqualTo("Có chỗ nào chưa rõ khi ôn thì hỏi trong cộng đồng Discord chung (discord.gg/SxdnzMqgVD).");
		assertThat(composer.text("proDiscord.leave", MailLocale.VI))
			.isEqualTo("Hết Pro bạn vẫn giữ tiến độ đã học và vẫn ở trong cộng đồng Discord chung.");
	}

	private static void snapshot(String name, MailMessage message) {
		try {
			Files.createDirectories(PREVIEW_DIR);
			Files.writeString(PREVIEW_DIR.resolve(name + ".html"), message.html(), StandardCharsets.UTF_8);
			Files.writeString(PREVIEW_DIR.resolve(name + ".txt"), message.text(), StandardCharsets.UTF_8);
		}
		catch (IOException e) {
			throw new IllegalStateException(e);
		}
	}

	@AfterAll
	static void listSnapshots() {
		assertThat(PREVIEW_DIR.resolve("new-post.vi.html")).exists();
	}

}
