package com.vinhnq.api.pro.domain;

/** A request row of the admin queue. */
public record AdminRequest(ProRequest request, UserRef user, String decidedByEmail) {
}
