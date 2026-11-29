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
import java.util.List;
import miniwallet.wallet.WalletService;
import miniwallet.wallet.account.Account;
import miniwallet.wallet.transfer.LedgerEntry;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Bộ khung: các API còn trả 501. Tiền trong JSON là chuỗi ("700.00") để không mất chữ số qua double. */
@RestController
@Validated
public class WalletController {

	private final WalletService wallet;

	public WalletController(WalletService wallet) {
		this.wallet = wallet;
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

	public record TransferResponse(long transferId, String status) {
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
		// TODO: gọi wallet.open, trả 201 + Location + AccountResponse
		throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "TODO");
	}

	@GetMapping("/accounts/{id}/balance")
	BalanceResponse balance(@PathVariable long id) {
		// TODO: trả số dư dạng chuỗi "700.00"
		throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "TODO");
	}

	@PostMapping("/transfers")
	ResponseEntity<TransferResponse> transfer(@Valid @RequestBody TransferRequest request) {
		// TODO: gọi wallet.transfer, trả 201 + TransferResponse(transferId, "COMPLETED")
		throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "TODO");
	}

	@GetMapping("/accounts/{id}/transactions")
	HistoryResponse history(@PathVariable long id, @RequestParam(required = false) Long cursor, @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit) {
		// TODO: một trang lịch sử; nextCursor = id dòng cuối khi trang đầy, null khi hết
		throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "TODO");
	}
}
