package miniwallet.wallet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.net.URI;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Link nhận tiền: mã = base62(id tuần tự) nên không bao giờ trùng. GET /p/{code} trả 302 (không 301: trình duyệt
 * cache 301 mãi, link không đổi đích hay thu hồi được nữa).
 */
@RestController
class PayLinkController {

	record CreatePayLink(@NotNull Long accountId, @NotNull @Positive BigDecimal amount) {
	}

	record PayLink(long accountId, BigDecimal amount) {
	}

	private final Wallet wallet;
	private final AtomicLong sequence = new AtomicLong();
	private final Map<Long, PayLink> links = new ConcurrentHashMap<>();

	PayLinkController(Wallet wallet) {
		this.wallet = wallet;
	}

	@PostMapping("/pay-links")
	ResponseEntity<Map<String, String>> create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreatePayLink request) {
		wallet.findOwned(request.accountId(), jwt.getSubject());
		long id = sequence.incrementAndGet();
		links.put(id, new PayLink(request.accountId(), request.amount()));
		String code = Base62.encode(id);
		return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("code", code, "url", "/p/" + code));
	}

	@GetMapping("/p/{code}")
	ResponseEntity<Void> open(@PathVariable String code) {
		PayLink link;
		try {
			link = links.get(Base62.decode(code));
		}
		catch (IllegalArgumentException | ArithmeticException e) {
			link = null;
		}
		if (link == null) {
			return ResponseEntity.notFound().build();
		}
		URI target = URI.create("/transfer?to=" + link.accountId() + "&amount=" + link.amount().toPlainString());
		return ResponseEntity.status(HttpStatus.FOUND).location(target).build();
	}
}
