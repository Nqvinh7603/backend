package com.vinhnq.api.comment.domain;

import java.util.List;

/** A comment in the moderation queue, with its author's account details and the report reasons. */
public record ModerationItem(Comment comment, String authorEmail, int authorRank, boolean authorBanned,
		List<ReportReason> reasons, List<String> notes) {
}
