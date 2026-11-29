package miniwallet.wallet.topup;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TopupController {

	record CreateTopup(@NotNull Long accountId, @NotNull BigDecimal amount, @NotBlank String clientRequestId) {
	}

	private final TopupService topups;

	TopupController(TopupService topups) {
		this.topups = topups;
	}

	/** Lần đầu 201; gửi lại cùng clientRequestId thì 200 với đúng giao dịch cũ. */
	@PostMapping("/topups")
	ResponseEntity<TopupService.Topup> create(@Valid @RequestBody CreateTopup request) {
		TopupService.Created result = topups.create(request.accountId(), request.amount(), request.clientRequestId());
		return ResponseEntity.status(result.replay() ? HttpStatus.OK : HttpStatus.CREATED).body(result.topup());
	}

	@ExceptionHandler(TopupRejectedException.class)
	ProblemDetail rejected(TopupRejectedException e) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.valueOf(e.status()), e.getMessage());
		problem.setProperty("code", e.code());
		return problem;
	}
}
