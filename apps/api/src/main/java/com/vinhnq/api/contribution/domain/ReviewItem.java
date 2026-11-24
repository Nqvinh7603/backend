package com.vinhnq.api.contribution.domain;

/** A contribution in the review queue, with its author's identity for editors. */
public record ReviewItem(Contribution contribution, String authorName, String authorEmail) {
}
