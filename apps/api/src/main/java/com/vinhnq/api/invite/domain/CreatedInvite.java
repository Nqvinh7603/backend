package com.vinhnq.api.invite.domain;

/** The raw token is only available here, once, to build the link. */
public record CreatedInvite(Invite invite, InviteToken token) {
}
