package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration.SentMail;
import com.vinhnq.api.pro.application.ProRequestService;
import com.vinhnq.api.user.domain.AppUser;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Direct admin grants mail the user with gift or extension wording (never "your request was approved"), carry the
 * admin's optional message escaped, keep the internal note out, and send nothing when notify is false. Renders are
 * written to {@code src/test/resources/mail-preview/} (gitignored) for review.
 */
class ProGrantMailTest extends ProSupport {

	private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private static final Path PREVIEW_DIR = Path.of("src/test/resources/mail-preview");

	@Autowired
	ProRequestService requests;

	private static String grantJson(String email, LocalDate expiresAt, String extra) {
		return "{\"email\":" + json(email) + ",\"expiresAt\":" + (expiresAt == null ? "null" : json(expiresAt.toString()))
				+ extra + "}";
	}

	private int userMails(AppUser user) {
		deliverMail();
		return mailbox.sentTo(user.email()).size();
	}

	@Test
	void givenFreeMember_whenAdminGrants7DaysWithMessage_thenGiftWording_messageEscaped_andNoteNotSent() throws Exception {
		AppUser member = existingUser();
		LocalDate end = LocalDate.now(ZONE).plusDays(7);
		postJson(admin(), "/api/admin/pro/grants", grantJson(member.email(), end,
				",\"note\":\"internal-only-note\",\"message\":\"Quà cho thành viên sớm <b>&</b> \\\"cảm ơn\\\"\""))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.mailed").value(true));

		SentMail mail = lastMailTo(member.email());
		snapshot("pro-granted.new.vi", mail);
		assertThat(mail.subject()).isEqualTo("SteelReed tặng bạn 7 ngày Pro");
		assertThat(mail.html()).contains("Bạn được tặng 7 ngày Pro")
			.contains("đến hết ngày " + DATE.format(end))
			.contains("Phỏng vấn thử")
			.contains(">Bắt đầu với Pro</a>")
			.contains("/interview/\"")
			.contains("Lời nhắn từ SteelReed: Quà cho thành viên sớm &lt;b&gt;&amp;&lt;/b&gt;")
			.contains("Bạn nhận email này vì")
			.contains("Có chỗ nào chưa rõ khi ôn thì hỏi trong cộng đồng Discord chung (discord.gg/SxdnzMqgVD).")
			.doesNotContain("<b>&</b>")
			.doesNotContain("được duyệt")
			.doesNotContain("internal-only-note");
		assertThat(mail.text()).contains("Lời nhắn từ SteelReed: Quà cho thành viên sớm <b>&</b>")
			.contains("discord.gg/SxdnzMqgVD")
			.doesNotContain("internal-only-note");
	}

	@Test
	void givenActivePro_whenAdminAdds7Days_thenExtensionWordingWithOldAndNewEnd() throws Exception {
		AppUser member = existingUser();
		LocalDate oldEnd = LocalDate.now(ZONE).plusDays(20);
		grant(member, requests.endOfDayPublic(oldEnd));
		LocalDate newEnd = oldEnd.plusDays(7);
		postJson(admin(), "/api/admin/pro/grants", grantJson(member.email(), newEnd,
				",\"message\":\"Bù cho 2 ngày Phỏng vấn thử bị lỗi.\""))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.mailed").value(true));

		SentMail mail = lastMailTo(member.email());
		snapshot("pro-granted.extend.vi", mail);
		assertThat(mail.subject()).isEqualTo("Gói Pro của bạn được cộng thêm 7 ngày");
		assertThat(mail.html()).contains("hết ngày " + DATE.format(oldEnd) + " sang hết ngày " + DATE.format(newEnd))
			.contains(">Xem tài khoản</a>")
			.contains("/me/\"")
			.contains("Lời nhắn từ SteelReed: Bù cho 2 ngày Phỏng vấn thử bị lỗi.")
			.contains("discord.gg/SxdnzMqgVD")
			.doesNotContain("tặng bạn")
			.doesNotContain("được duyệt");
	}

	@Test
	void givenNoEndDate_thenForeverGiftSubject_andWithoutMessageNoQuote() throws Exception {
		AppUser member = existingUser();
		postJson(admin(), "/api/admin/pro/grants", grantJson(member.email(), null, ""))
			.andExpect(status().isCreated());
		SentMail mail = lastMailTo(member.email());
		snapshot("pro-granted.new-forever.vi", mail);
		assertThat(mail.subject()).isEqualTo("SteelReed tặng bạn Pro không thời hạn");
		assertThat(mail.html()).doesNotContain("Lời nhắn từ SteelReed");
	}

	@Test
	void givenNotifyFalse_thenProIsGivenButNothingIsSent_andGrantThatChangesNothingSendsNothing() throws Exception {
		AppUser member = existingUser();
		int before = userMails(member);
		postJson(admin(), "/api/admin/pro/grants", grantJson(member.email(), LocalDate.now(ZONE).plusDays(7),
				",\"notify\":false,\"message\":\"hi\""))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.mailed").value(false));
		getAs(member, "/api/me").andExpect(jsonPath("$.tier").value("PRO"));
		assertThat(userMails(member)).isEqualTo(before);

		AppUser lifetime = proUser();
		int lifetimeBefore = userMails(lifetime);
		postJson(admin(), "/api/admin/pro/grants", grantJson(lifetime.email(), LocalDate.now(ZONE).plusDays(7), ""))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.mailed").value(false));
		assertThat(userMails(lifetime)).isEqualTo(lifetimeBefore);
	}

	@Test
	void givenMessageOver300Chars_thenBadRequest() throws Exception {
		AppUser member = existingUser();
		postJson(admin(), "/api/admin/pro/grants", grantJson(member.email(), null,
				",\"message\":\"" + "x".repeat(301) + "\""))
			.andExpect(status().isBadRequest());
	}

	private static void snapshot(String name, SentMail mail) {
		try {
			Files.createDirectories(PREVIEW_DIR);
			Files.writeString(PREVIEW_DIR.resolve(name + ".html"), mail.html(), StandardCharsets.UTF_8);
			Files.writeString(PREVIEW_DIR.resolve(name + ".txt"), "Subject: " + mail.subject() + "\n\n" + mail.text(),
					StandardCharsets.UTF_8);
		}
		catch (IOException e) {
			throw new IllegalStateException(e);
		}
	}

}
