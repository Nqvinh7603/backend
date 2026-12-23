package com.vinhnq.api.bugreport.domain;

/** What was sent: from the "Góp ý & báo lỗi" dialog an idea or something broken, from /mentor/ a mentor request. */
public enum BugReportKind {

	FEEDBACK, BUG,
	/**
	 * "Đăng ký nói chuyện" on /mentor/ (23/12/2026): the goal is the message, the reply address is required, the other
	 * answers (when, chat handle, link) are labelled lines in {@code steps}.
	 */
	MENTOR

}
