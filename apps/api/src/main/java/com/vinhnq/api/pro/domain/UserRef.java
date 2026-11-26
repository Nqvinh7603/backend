package com.vinhnq.api.pro.domain;

/** The few user columns an admin list shows. */
public record UserRef(long id, String email, String name, String avatarUrl, int rank) {
}
