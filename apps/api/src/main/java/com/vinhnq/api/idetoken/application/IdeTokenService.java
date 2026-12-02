package com.vinhnq.api.idetoken.application;

import com.vinhnq.api.idetoken.domain.IdeToken;
import com.vinhnq.api.idetoken.persistence.IdeTokenRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.SecretToken;
import com.vinhnq.api.shared.security.BearerTokenLookup;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Personal access tokens for the IDE plugins: created and revoked on the web (session), used as a bearer token on
 * /api/code/** only (see shared.security.BearerTokenFilter). The secret is returned once and only its hash is kept.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class IdeTokenService implements BearerTokenLookup {

	private final IdeTokenRepository tokens;

	/** A new token: the full secret (shown once) and how it will be listed afterwards. */
	public record Created(String token, IdeToken info) {
	}

	@Transactional
	public Created create(long userId, String rawName) {
		String name = rawName == null ? "" : rawName.strip();
		if (name.isEmpty() || name.length() > 60) {
			throw new InvalidInputException("Name must be 1 to 60 characters");
		}
		tokens.lockUser(userId);
		if (tokens.active(userId).size() >= IdeToken.MAX_ACTIVE) {
			throw new ConflictException("At most " + IdeToken.MAX_ACTIVE + " active tokens; revoke one first");
		}
		SecretToken secret = SecretToken.generate();
		String prefix = IdeToken.SCHEME + secret.value().substring(0, 6);
		long id = tokens.insert(userId, name, secret.hash(), prefix, IdeToken.TTL_DAYS);
		IdeToken info = tokens.active(userId).stream().filter(t -> t.id() == id).findFirst().orElseThrow();
		return new Created(IdeToken.SCHEME + secret.value(), info);
	}

	@Transactional(readOnly = true)
	public List<IdeToken> list(long userId) {
		return tokens.active(userId);
	}

	@Transactional
	public void revoke(long userId, long id) {
		if (!tokens.revoke(userId, id)) {
			throw new NotFoundException("Token not found");
		}
	}

	/** Malformed, unknown, revoked or expired → empty. Marks the token as used (at most every few minutes). */
	@Override
	@Transactional
	public Optional<Long> ownerOf(String token) {
		if (token == null || !token.startsWith(IdeToken.SCHEME)) {
			return Optional.empty();
		}
		String value = token.substring(IdeToken.SCHEME.length());
		if (!SecretToken.isWellFormed(value)) {
			return Optional.empty();
		}
		String hash = new SecretToken(value).hash();
		Optional<Long> owner = tokens.ownerOf(hash);
		owner.ifPresent(id -> tokens.touch(hash));
		return owner;
	}

}
