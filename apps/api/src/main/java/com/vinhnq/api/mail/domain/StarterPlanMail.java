package com.vinhnq.api.mail.domain;

import java.util.List;

/**
 * The Day-1 / Day-3 "3 câu hôm nay cho level X" mail of a new member.
 *
 * @param mail 1 or 3 (days after sign-up)
 * @param level display name of the member's level (Junior, Middle, Senior)
 * @param questions the free questions, each with an absolute link already tagged with its {@code ?ref=}
 */
public record StarterPlanMail(int mail, String level, List<Question> questions) {

	public record Question(String title, String url) {
	}

}
