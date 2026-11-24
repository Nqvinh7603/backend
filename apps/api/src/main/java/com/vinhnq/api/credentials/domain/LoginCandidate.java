package com.vinhnq.api.credentials.domain;

import com.vinhnq.api.user.domain.AppUser;

/** The account a login email points to, with its password credential. */
public record LoginCandidate(AppUser user, Credential credential) {
}
