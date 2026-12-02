package com.vinhnq.api.shared.security;

import java.util.Optional;

/** Port implemented by the IDE-token feature: which member a plugin's bearer token belongs to, if it is live. */
public interface BearerTokenLookup {

	Optional<Long> ownerOf(String token);

}
