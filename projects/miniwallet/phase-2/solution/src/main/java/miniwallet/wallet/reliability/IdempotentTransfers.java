package miniwallet.wallet.reliability;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import miniwallet.wallet.WalletException;
import miniwallet.wallet.WalletService;
import miniwallet.wallet.transfer.Transfer;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * POST /transfers với Idempotency-Key. Ba nhánh:
 * claim được key (INSERT ... ON CONFLICT DO NOTHING trả 1) -> chuyển tiền, lưu response vào cùng dòng, cùng transaction;
 * key đã có, cùng hash -> trả lại response cũ; key đã có, khác hash -> 422 IDEMPOTENCY_KEY_REUSED.
 * Request trùng tới khi request đầu chưa commit: INSERT của nó chờ khoá của PRIMARY KEY, rồi rơi vào nhánh hai.
 */
@Service
public class IdempotentTransfers {

	public record Result(int status, String body) {
	}

	record TransferBody(long transferId, String status) {
	}

	private final JdbcTemplate jdbc;
	private final WalletService wallet;
	private final RateLimiter rateLimiter;
	private final JsonMapper json;

	public IdempotentTransfers(JdbcTemplate jdbc, WalletService wallet, RateLimiter rateLimiter, JsonMapper json) {
		this.jdbc = jdbc;
		this.wallet = wallet;
		this.rateLimiter = rateLimiter;
		this.json = json;
	}

	@Transactional
	public Result transfer(String key, long fromId, long toId, BigDecimal amount) {
		if (key == null) {
			return execute(fromId, toId, amount);
		}
		String hash = hash(fromId + "|" + toId + "|" + amount.stripTrailingZeros().toPlainString());
		int claimed = jdbc.update("insert into idempotency_record (idem_key, request_hash) values (?, ?) on conflict do nothing", key, hash);
		if (claimed == 0) {
			Map<String, Object> stored = jdbc.queryForMap("select request_hash, http_status, response_body from idempotency_record where idem_key = ?", key);
			if (!hash.equals(stored.get("request_hash"))) {
				throw new WalletException(HttpStatus.UNPROCESSABLE_CONTENT, "IDEMPOTENCY_KEY_REUSED", "Idempotency-Key was used with a different request");
			}
			return new Result((Integer) stored.get("http_status"), (String) stored.get("response_body"));
		}
		Result result = execute(fromId, toId, amount);
		jdbc.update("update idempotency_record set http_status = ?, response_body = ? where idem_key = ?", result.status(), result.body(), key);
		return result;
	}

	private Result execute(long fromId, long toId, BigDecimal amount) {
		rateLimiter.checkTransfer(fromId);
		Transfer transfer = wallet.transfer(fromId, toId, amount);
		String body = json.writeValueAsString(new TransferBody(transfer.getId(), transfer.getStatus()));
		return new Result(201, body);
	}

	private static String hash(String value) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
