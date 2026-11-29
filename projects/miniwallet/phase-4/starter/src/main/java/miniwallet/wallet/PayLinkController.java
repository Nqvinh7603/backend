package miniwallet.wallet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** Link nhận tiền. */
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

	/** TODO: chỉ chủ accountId tạo được; mã = Base62.encode(id tuần tự); trả 201 {code, url: "/p/{code}"}. */
	@PostMapping("/pay-links")
	ResponseEntity<Map<String, String>> create(@RequestHeader(name = "X-User-Id", required = false) String user, @Valid @RequestBody CreatePayLink request) {
		return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
	}

	/** TODO: 302 với Location: /transfer?to={accountId}&amount={amount}; mã không có thì 404. */
	@GetMapping("/p/{code}")
	ResponseEntity<Void> open(@PathVariable String code) {
		return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
	}
}
