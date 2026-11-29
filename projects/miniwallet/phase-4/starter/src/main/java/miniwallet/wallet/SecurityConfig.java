package miniwallet.wallet;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

/**
 * TODO(lab xac-thuc-session-cookie-va-jwt): hiện mọi request đều mở và danh tính lấy từ header X-User-Id do client tự gửi.
 * Đổi thành: POST /auth/token và GET /p/** mở; còn lại bắt buộc Bearer JWT HS256 (khoá miniwallet.jwt.secret), còn hạn,
 * đúng chữ ký; không session. Danh tính chỉ lấy từ "sub" đã kiểm.
 */
@Configuration(proxyBeanMethods = false)
class SecurityConfig {

	@Bean
	SecurityFilterChain api(HttpSecurity http) throws Exception {
		return http
			.csrf(csrf -> csrf.disable())
			.authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
			.build();
	}
}
