package miniwallet.wallet.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.math.BigDecimal;
import java.net.URI;
import java.util.List;
import miniwallet.wallet.WalletService;
import miniwallet.wallet.account.Account;
import miniwallet.wallet.reliability.IdempotentTransfers;
import miniwallet.wallet.transfer.LedgerEntry;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Tiền trong JSON là chuỗi ("700.00") để không mất chữ số qua double. */
@RestController
@Validated
public class WalletController {

	private final WalletService wallet;
	private final IdempotentTransfers idempotent;

	public WalletController(WalletService wallet, IdempotentTransfers idempotent) {
		this.wallet = wallet;
		this.idempotent = idempotent;
	}

	public record OpenAccountRequest(@NotBlank String owner, @NotNull @PositiveOrZero @Digits(integer = 17, fraction = 2) BigDecimal openingBalance) {
	}

	public record AccountResponse(long id, String owner, String currency, String balance) {
		static AccountResponse of(Account account) {
			return new AccountResponse(account.getId(), account.getOwner(), account.getCurrency(), account.getBalance().toPlainString());
		}
	}

	public record BalanceResponse(long accountId, String balance, String currency) {
	}

	public record TransferRequest(@NotNull Long fromAccountId, @NotNull Long toAccountId, @NotNull @Positive @Digits(integer = 17, fraction = 2) BigDecimal amount) {
	}

	public record EntryResponse(long entryId, long transferId, String amount, String balanceAfter, String createdAt) {
		static EntryResponse of(LedgerEntry entry) {
			return new EntryResponse(entry.getId(), entry.getTransferId(), entry.getAmount().toPlainString(), entry.getBalanceAfter().toPlainString(), String.valueOf(entry.getCreatedAt()));
		}
	}

	public record HistoryResponse(List<EntryResponse> items, String nextCursor) {
	}

	@PostMapping("/accounts")
	ResponseEntity<AccountResponse> open(@Valid @RequestBody OpenAccountRequest request) {
		Account account = wallet.open(request.owner(), request.openingBalance());
		return ResponseEntity.created(URI.create("/accounts/" + account.getId())).body(AccountResponse.of(account));
	}

	@GetMapping("/accounts/{id}/balance")
	BalanceResponse balance(@PathVariable long id) {
		return new BalanceResponse(id, wallet.balance(id), "VND");
	}

	@PostMapping("/transfers")
	ResponseEntity<String> transfer(@RequestHeader(name = "Idempotency-Key", required = false) String key, @Valid @RequestBody TransferRequest request) {
		IdempotentTransfers.Result result = idempotent.transfer(key, request.fromAccountId(), request.toAccountId(), request.amount());
		return ResponseEntity.status(result.status()).contentType(MediaType.APPLICATION_JSON).body(result.body());
	}

	@GetMapping("/accounts/{id}/transactions")
	HistoryResponse history(@PathVariable long id, @RequestParam(required = false) Long cursor, @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit) {
		List<LedgerEntry> page = wallet.history(id, cursor, limit);
		String next = page.size() == limit ? String.valueOf(page.getLast().getId()) : null;
		return new HistoryResponse(page.stream().map(EntryResponse::of).toList(), next);
	}
}
