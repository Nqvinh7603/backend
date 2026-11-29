package miniwallet.wallet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Đứng thay auth-service cho gọn: phát JWT ngắn hạn. Không kiểm mật khẩu: chỉ dùng ở máy dev. */
@RestController
class AuthController {

	record TokenRequest(@NotBlank String username) {
	}

	private final JwtEncoder encoder;
	private final Duration ttl;

	AuthController(JwtEncoder encoder, @Value("${miniwallet.jwt.ttl:5m}") Duration ttl) {
		this.encoder = encoder;
		this.ttl = ttl;
	}

	@PostMapping("/auth/token")
	Map<String, Object> token(@Valid @RequestBody TokenRequest request) {
		Instant now = Instant.now();
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.subject(request.username())
			.issuedAt(now)
			.expiresAt(now.plus(ttl))
			.id(UUID.randomUUID().toString())
			.build();
		String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
		return Map.of("accessToken", token, "tokenType", "Bearer", "expiresIn", ttl.toSeconds());
	}
}
