package com.vinhnq.api.notification.domain;

/**
 * One thing to tell a member. {@code sourceKey} names what caused it ({@code mail:12}): a member gets it once.
 * {@code href}: a path of this site or null. {@code commentId}: hidden from the list once that comment is not visible.
 */
public record NewNotification(Category category, String kind, String title, String body, String href, Long commentId,
		String sourceKey) {

	private static final int TITLE = 300;

	public NewNotification {
		title = title.length() > TITLE ? title.substring(0, TITLE - 1) + "…" : title;
	}

}
