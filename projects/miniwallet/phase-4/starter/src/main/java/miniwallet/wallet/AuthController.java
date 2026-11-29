package miniwallet.wallet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Đứng thay auth-service cho gọn. Không kiểm mật khẩu: chỉ dùng ở máy dev. */
@RestController
class AuthController {

	record TokenRequest(@NotBlank String username) {
	}

	/** TODO: ký JWT HS256 có sub = username, iat, exp = iat + miniwallet.jwt.ttl (5 phút), jti; trả {accessToken, tokenType, expiresIn}. */
	@PostMapping("/auth/token")
	Map<String, Object> token(@Valid @RequestBody TokenRequest request) {
		throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "TODO");
	}
}
