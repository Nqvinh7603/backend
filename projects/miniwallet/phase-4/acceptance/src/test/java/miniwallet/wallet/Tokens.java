package miniwallet.wallet;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;

/** Ký JWT HS256 ngay trong test để thử token hết hạn, sai khoá, bị sửa payload. */
final class Tokens {

	private final byte[] secret;

	Tokens(String secret) {
		this.secret = secret.getBytes(StandardCharsets.UTF_8);
	}

	String valid(String user) {
		return sign(user, Instant.now().plus(Duration.ofMinutes(5)), secret);
	}

	String expired(String user) {
		return sign(user, Instant.now().minus(Duration.ofMinutes(10)), secret);
	}

	String signedWithAnotherKey(String user) {
		return sign(user, Instant.now().plus(Duration.ofMinutes(5)), "another-secret-another-secret-another-32b".getBytes(StandardCharsets.UTF_8));
	}

	/** Đổi sub trong payload, giữ nguyên chữ ký cũ. */
	String tampered(String token, String newSubject) {
		String[] parts = token.split("\\.");
		String payload = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
		String forged = payload.replaceFirst("\"sub\":\"[^\"]*\"", "\"sub\":\"" + newSubject + "\"");
		return parts[0] + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(forged.getBytes(StandardCharsets.UTF_8)) + "." + parts[2];
	}

	private static String sign(String user, Instant expiresAt, byte[] key) {
		try {
			JWTClaimsSet claims = new JWTClaimsSet.Builder()
				.subject(user)
				.issueTime(Date.from(expiresAt.minus(Duration.ofMinutes(5))))
				.expirationTime(Date.from(expiresAt))
				.jwtID(UUID.randomUUID().toString())
				.build();
			SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
			jwt.sign(new MACSigner(key));
			return jwt.serialize();
		}
		catch (JOSEException e) {
			throw new IllegalStateException(e);
		}
	}
}
