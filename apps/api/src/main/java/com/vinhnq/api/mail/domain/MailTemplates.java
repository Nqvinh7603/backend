package com.vinhnq.api.mail.domain;

import java.time.Duration;

/** Plain-Java templates (HTML + text) in Vietnamese and English; user-supplied values are HTML-escaped. */
public final class MailTemplates {

	public static final String VERIFY_EMAIL = "verify_email";

	public static final String RESET_PASSWORD = "reset_password";

	public static final String INVITE = "invite";

	private static final String SITE = "Sổ ôn Backend";

	private MailTemplates() {
	}

	public static MailMessage verifyEmail(MailLocale locale, String to, String name, String link, Duration ttl) {
		boolean vi = locale == MailLocale.VI;
		String subject = vi ? "Xác nhận email cho " + SITE : "Confirm your email for " + SITE;
		String intro = vi ? "Chào %s, bấm nút dưới đây để xác nhận email và đăng nhập."
				: "Hi %s, click the button below to confirm your email and sign in.";
		String button = vi ? "Xác nhận email" : "Confirm email";
		String footer = vi ? "Liên kết hết hạn sau %d giờ. Nếu bạn không đăng ký, hãy bỏ qua email này."
				: "The link expires in %d hours. If you did not sign up, ignore this email.";
		return render(VERIFY_EMAIL, to, subject, intro.formatted(greetName(name, vi)), button, link,
				footer.formatted(ttl.toHours()));
	}

	public static MailMessage resetPassword(MailLocale locale, String to, String name, String link, Duration ttl) {
		boolean vi = locale == MailLocale.VI;
		String subject = vi ? "Đặt lại mật khẩu " + SITE : "Reset your " + SITE + " password";
		String intro = vi ? "Chào %s, bấm nút dưới đây để đặt mật khẩu mới."
				: "Hi %s, click the button below to choose a new password.";
		String button = vi ? "Đặt mật khẩu mới" : "Choose a new password";
		String footer = vi
				? "Liên kết dùng được một lần, hết hạn sau %d phút. Nếu bạn không yêu cầu, hãy bỏ qua email này."
				: "The link works once and expires in %d minutes. If you did not ask for it, ignore this email.";
		return render(RESET_PASSWORD, to, subject, intro.formatted(greetName(name, vi)), button, link,
				footer.formatted(ttl.toMinutes()));
	}

	public static MailMessage invite(MailLocale locale, String to, String inviterName, String role, String link,
			Duration ttl) {
		boolean vi = locale == MailLocale.VI;
		String subject = vi ? "Lời mời tham gia " + SITE : "You're invited to " + SITE;
		String intro = vi ? "%s mời bạn tham gia " + SITE + " với vai trò %s."
				: "%s invited you to join " + SITE + " as %s.";
		String inviter = inviterName == null || inviterName.isBlank() ? (vi ? "Quản trị viên" : "An admin")
				: inviterName;
		String button = vi ? "Nhận lời mời" : "Accept invite";
		String footer = vi ? "Lời mời hết hạn sau %d ngày." : "The invite expires in %d days.";
		return render(INVITE, to, subject, intro.formatted(inviter, role), button, link,
				footer.formatted(ttl.toDays()));
	}

	private static String greetName(String name, boolean vi) {
		return name == null || name.isBlank() ? (vi ? "bạn" : "there") : name;
	}

	private static MailMessage render(String kind, String to, String subject, String intro, String button,
			String link, String footer) {
		String text = intro + "\n\n" + link + "\n\n" + footer + "\n\n— " + SITE + "\n";
		String html = """
				<!doctype html>
				<html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:system-ui,sans-serif;color:#1f2328">
				<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:8px;padding:28px">
				<p style="font-size:16px;line-height:1.5;margin:0 0 20px">%s</p>
				<p style="margin:0 0 24px"><a href="%s" style="display:inline-block;background:#1f6feb;color:#fff;\
				text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600">%s</a></p>
				<p style="font-size:13px;line-height:1.5;color:#59636e;margin:0 0 8px">%s</p>
				<p style="font-size:12px;color:#8c959f;word-break:break-all;margin:0">%s</p>
				</div></body></html>
				""".formatted(escape(intro), escape(link), escape(button), escape(footer), escape(link));
		return new MailMessage(kind, to, subject, html, text);
	}

	static String escape(String value) {
		return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
			.replace("'", "&#39;");
	}

}
