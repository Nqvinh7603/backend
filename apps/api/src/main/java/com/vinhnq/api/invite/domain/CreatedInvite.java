package com.vinhnq.api.invite.domain;

/** The raw token is only available here, once: in the link returned to the admin and emailed to the invitee. */
public record CreatedInvite(Invite invite, InviteToken token, String link) {
}
