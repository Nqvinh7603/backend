package com.vinhnq.api.credentials.persistence;

import com.vinhnq.api.credentials.domain.Credential;
import com.vinhnq.api.credentials.domain.TokenPurpose;
import com.vinhnq.api.shared.domain.SecretToken;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

/** Passwords, one-time email tokens and login attempts. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CredentialRepository {

	private final CredentialJpaRepository credentials;

	private final AuthTokenJpaRepository tokens;

	private final LoginAttemptJpaRepository attempts;

	public Optional<Credential> find(long userId) {
		return credentials.findByUserId(userId).map(PasswordCredentialEntity::toDomain);
	}

	public void save(long userId, String hash, boolean verified) {
		credentials.save(userId, hash, verified);
	}

	public void markVerified(long userId) {
		credentials.markVerified(userId);
	}

	public void rehash(long userId, String hash) {
		credentials.rehash(userId, hash);
	}

	public void deleteUnverified(long userId) {
		credentials.deleteUnverified(userId);
	}

	/** Issues a new token and voids older unused ones of the same purpose. */
	public SecretToken issueToken(long userId, TokenPurpose purpose) {
		tokens.invalidateOutstanding(userId, purpose.name());
		SecretToken token = SecretToken.generate();
		tokens.insert(UUID.randomUUID(), userId, purpose.name(), token.hash(), purpose.ttl().toSeconds());
		return token;
	}

	/** @return the token's user if it was valid; the token is used up either way */
	public Optional<Long> consumeToken(SecretToken token, TokenPurpose purpose) {
		if (tokens.consume(token.hash(), purpose.name()) != 1) {
			return Optional.empty();
		}
		return tokens.findByHash(token.hash()).map(AuthTokenEntity::userId);
	}

	/** Reads without consuming. */
	public Optional<Long> peekToken(SecretToken token, TokenPurpose purpose) {
		return tokens.findUsable(token.hash(), purpose.name()).map(AuthTokenEntity::userId);
	}

	public void invalidateTokens(long userId, TokenPurpose purpose) {
		tokens.invalidateOutstanding(userId, purpose.name());
	}

	public void recordAttempt(String email, String ip, boolean success) {
		attempts.insert(email, ip, success);
	}

	public long failuresByEmailSince(String email, Instant since) {
		return attempts.countFailuresByEmail(email, since);
	}

	public long failuresByIpSince(String ip, Instant since) {
		return attempts.countFailuresByIp(ip, since);
	}

	public long failuresByEmailAndIpSince(String email, String ip, Instant since) {
		return attempts.countFailuresByEmailAndIp(email, ip, since);
	}

	public int purge(Instant attemptsBefore, Instant tokensExpiredBefore) {
		return attempts.deleteBefore(attemptsBefore) + tokens.deleteExpiredBefore(tokensExpiredBefore);
	}

}
