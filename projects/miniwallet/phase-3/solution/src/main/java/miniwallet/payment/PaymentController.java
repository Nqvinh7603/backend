package miniwallet.payment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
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
class PaymentController {

	record CreateTopup(@NotNull Long accountId, @NotNull @Positive @Digits(integer = 17, fraction = 2) BigDecimal amount) {
	}

	record Ipn(@NotBlank String txnRef, @NotNull BigDecimal amount, @NotNull @Pattern(regexp = "SUCCESS|FAILED") String status) {
	}

	private final TopupService topups;

	PaymentController(TopupService topups) {
		this.topups = topups;
	}

	@PostMapping("/topups")
	@ResponseStatus(HttpStatus.CREATED)
	TopupService.Topup create(@Valid @RequestBody CreateTopup request) {
		return topups.create(request.accountId(), request.amount());
	}

	@GetMapping("/topups/{txnRef}")
	TopupService.Topup get(@PathVariable String txnRef) {
		return topups.find(txnRef);
	}

	/** Cổng thanh toán gọi về: có thể muộn, trùng, hoặc song song. 2xx nghĩa là "đã nhận, đừng gửi lại". */
	@PostMapping("/ipn")
	Map<String, String> ipn(@Valid @RequestBody Ipn request) {
		return Map.of("result", topups.handleIpn(request.txnRef(), request.amount(), "SUCCESS".equals(request.status())).name());
	}

	@ExceptionHandler(PaymentException.class)
	ProblemDetail failed(PaymentException e) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(e.status(), e.getMessage());
		problem.setProperty("code", e.code());
		return problem;
	}
}
