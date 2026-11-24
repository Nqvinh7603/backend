package com.vinhnq.api.newsletter.domain;

import java.time.Instant;

/** A slug that already has a campaign: the web marks the post "sent on …" and hides the send button. */
public record AnnouncedPost(String slug, long campaignId, Instant sentAt) {
}
