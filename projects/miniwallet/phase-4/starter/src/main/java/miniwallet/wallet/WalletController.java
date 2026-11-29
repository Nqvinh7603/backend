package miniwallet.wallet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * TODO(lab xac-thuc-session-cookie-va-jwt): người gọi đang lấy từ header X-User-Id client tự gửi, và balance chưa kiểm chủ
 * (IDOR). Lấy danh tính từ JWT đã kiểm (@AuthenticationPrincipal Jwt) và dùng wallet.findOwned.
 */
@RestController
class WalletController {

	record OpenRequest(@NotNull @PositiveOrZero BigDecimal openingBalance) {
	}

	record TransferRequest(@NotNull Long fromAccountId, @NotNull Long toAccountId, @NotNull @Positive BigDecimal amount) {
	}

	private final Wallet wallet;

	WalletController(Wallet wallet) {
		this.wallet = wallet;
	}

	@PostMapping("/accounts")
	@ResponseStatus(HttpStatus.CREATED)
	Wallet.Account open(@RequestHeader(name = "X-User-Id", required = false) String user, @Valid @RequestBody OpenRequest request) {
		return wallet.open(user, request.openingBalance());
	}

	@GetMapping("/accounts/{id}/balance")
	Map<String, Object> balance(@RequestHeader(name = "X-User-Id", required = false) String user, @PathVariable long id) {
		return Map.of("accountId", id, "balance", wallet.find(id).balance().toPlainString());
	}

	@PostMapping("/transfers")
	@ResponseStatus(HttpStatus.CREATED)
	Map<String, String> transfer(@RequestHeader(name = "X-User-Id", required = false) String user, @Valid @RequestBody TransferRequest request) {
		wallet.transfer(user, request.fromAccountId(), request.toAccountId(), request.amount());
		return Map.of("status", "COMPLETED");
	}

	/** TODO: SSE (text/event-stream) chỉ cho chủ tài khoản: gửi event "balance" với số dư hiện tại ngay khi mở, rồi mỗi lần số dư đổi (Wallet.onBalanceChange). */
	@GetMapping(path = "/accounts/{id}/balance/stream", produces = "text/event-stream")
	SseEmitter stream(@RequestHeader(name = "X-User-Id", required = false) String user, @PathVariable long id) throws IOException {
		throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "TODO");
	}
}
