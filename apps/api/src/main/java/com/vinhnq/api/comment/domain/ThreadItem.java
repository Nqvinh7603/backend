package com.vinhnq.api.comment.domain;

import java.util.List;

/** A top-level comment with the first replies and how many there are in all (visible to this reader). */
public record ThreadItem(Comment comment, List<Comment> replies, int replyCount) {
}
