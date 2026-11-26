package com.vinhnq.api.pro.domain;

/** An active entitlement with its holder, for the admin "members" list. */
public record AdminMember(Entitlement entitlement, UserRef user, String grantedByEmail) {
}
