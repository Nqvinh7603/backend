package com.vinhnq.api.invite.domain;

/** An invite as listed for admins, with the inviter's email. */
public record InviteListItem(Invite invite, String invitedByEmail) {
}
