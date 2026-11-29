package miniwallet.bnpl;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class BnplController {

	record OpenWallet(@NotNull @PositiveOrZero Long balance) {
	}

	record OpenCreditLine(@NotNull Long accountId, @NotNull @PositiveOrZero Long limit) {
	}

	/** purchasedAt tuỳ chọn (ISO-8601, ví dụ 2026-01-30T18:00:00Z) để thử lịch; bỏ trống là bây giờ. */
	record CreatePurchase(@NotNull Long accountId, @NotNull @Positive Long amount, @NotNull @Min(2) @Max(12) Integer installments, Instant purchasedAt) {
	}

	private final BnplService bnpl;

	BnplController(BnplService bnpl) {
		this.bnpl = bnpl;
	}

	@PostMapping("/wallet-accounts")
	@ResponseStatus(HttpStatus.CREATED)
	Map<String, Long> openWallet(@Valid @RequestBody OpenWallet request) {
		return Map.of("id", bnpl.openWallet(request.balance()));
	}

	@PostMapping("/credit-lines")
	@ResponseStatus(HttpStatus.CREATED)
	Map<String, Object> openCreditLine(@Valid @RequestBody OpenCreditLine request) {
		bnpl.openCreditLine(request.accountId(), request.limit());
		return bnpl.creditLine(request.accountId());
	}

	@GetMapping("/credit-lines/{accountId}")
	Map<String, Object> creditLine(@PathVariable long accountId) {
		return bnpl.creditLine(accountId);
	}

	@PostMapping("/purchases")
	@ResponseStatus(HttpStatus.CREATED)
	BnplService.Purchase purchase(@Valid @RequestBody CreatePurchase request) {
		return bnpl.purchase(request.accountId(), request.amount(), request.installments(), request.purchasedAt());
	}

	@ExceptionHandler(BnplException.class)
	ProblemDetail failed(BnplException e) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(e.status(), e.getMessage());
		problem.setProperty("code", e.code());
		return problem;
	}
}
