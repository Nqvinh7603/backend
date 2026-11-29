package miniwallet.wallet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Người gọi là jwt.getSubject(), đã kiểm chữ ký và hạn. */
@RestController
class WalletController {

	record OpenRequest(@NotNull @PositiveOrZero BigDecimal openingBalance) {
	}

	record TransferRequest(@NotNull Long fromAccountId, @NotNull Long toAccountId, @NotNull @Positive BigDecimal amount) {
	}

	private final Wallet wallet;
	private final Set<SseEmitter> emitters = ConcurrentHashMap.newKeySet();

	WalletController(Wallet wallet) {
		this.wallet = wallet;
	}

	/** Tắt app: đóng mọi stream để graceful shutdown không phải chờ, client tự kết nối lại instance khác. */
	@EventListener(ContextClosedEvent.class)
	void closeStreams() {
		emitters.forEach(SseEmitter::complete);
	}

	@PostMapping("/accounts")
	@ResponseStatus(HttpStatus.CREATED)
	Wallet.Account open(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody OpenRequest request) {
		return wallet.open(jwt.getSubject(), request.openingBalance());
	}

	@GetMapping("/accounts/{id}/balance")
	Map<String, Object> balance(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
		return Map.of("accountId", id, "balance", wallet.findOwned(id, jwt.getSubject()).balance().toPlainString());
	}

	@PostMapping("/transfers")
	@ResponseStatus(HttpStatus.CREATED)
	Map<String, String> transfer(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody TransferRequest request) {
		wallet.transfer(jwt.getSubject(), request.fromAccountId(), request.toAccountId(), request.amount());
		return Map.of("status", "COMPLETED");
	}

	/** SSE: gửi số dư hiện tại ngay khi mở, rồi mỗi lần đổi. Mỗi kết nối giữ một virtual thread rẻ, không giữ thread pool. */
	@GetMapping(path = "/accounts/{id}/balance/stream", produces = "text/event-stream")
	SseEmitter stream(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) throws IOException {
		Wallet.Account account = wallet.findOwned(id, jwt.getSubject());
		SseEmitter emitter = new SseEmitter(0L);
		Runnable unsubscribe = wallet.onBalanceChange((accountId, balance) -> {
			if (accountId == id) {
				try {
					emitter.send(SseEmitter.event().name("balance").data(balance.toPlainString()));
				}
				catch (IOException | IllegalStateException e) {
					emitter.completeWithError(e);
				}
			}
		});
		emitters.add(emitter);
		Runnable cleanup = () -> {
			unsubscribe.run();
			emitters.remove(emitter);
		};
		emitter.onCompletion(cleanup);
		emitter.onTimeout(cleanup);
		emitter.onError(error -> cleanup.run());
		emitter.send(SseEmitter.event().name("balance").data(account.balance().toPlainString()));
		return emitter;
	}
}
