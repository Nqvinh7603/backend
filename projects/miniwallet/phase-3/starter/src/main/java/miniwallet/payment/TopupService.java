package miniwallet.payment;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Nạp tiền: tạo giao dịch PENDING, rồi chờ IPN của cổng thanh toán. */
@Service
public class TopupService {

	public record Topup(long id, String txnRef, long accountId, BigDecimal amount, String status) {
	}

	public enum IpnResult {
		OK, DUPLICATE
	}

	private final JdbcTemplate jdbc;
	private final WalletClient wallet;
	private final TopupEvents events;

	public TopupService(JdbcTemplate jdbc, WalletClient wallet, TopupEvents events) {
		this.jdbc = jdbc;
		this.wallet = wallet;
		this.events = events;
	}

	public Topup create(long accountId, BigDecimal amount) {
		String txnRef = UUID.randomUUID().toString();
		jdbc.update("insert into payment.topup (txn_ref, account_id, amount, status) values (?, ?, ?, 'PENDING')", txnRef, accountId, amount);
		return find(txnRef);
	}

	public Topup find(String txnRef) {
		List<Topup> found = jdbc.query("select id, txn_ref, account_id, amount, status from payment.topup where txn_ref = ?",
				(rs, row) -> new Topup(rs.getLong("id"), rs.getString("txn_ref"), rs.getLong("account_id"), rs.getBigDecimal("amount"), rs.getString("status")), txnRef);
		if (found.isEmpty()) {
			throw new PaymentException(HttpStatus.NOT_FOUND, "TOPUP_NOT_FOUND", "no topup " + txnRef);
		}
		return found.getFirst();
	}

	/**
	 * TODO(labs microservices-ranh-gioi-service, message-broker-va-cach-chon): xử lý IPN.
	 * - Sai số tiền: PaymentException 400 AMOUNT_MISMATCH. FAILED: PENDING -> FAILED.
	 * - SUCCESS: cộng tiền đúng một lần dù IPN tới trùng, song song, hay ví đang lỗi (lỗi thì để PaymentException 503 bay ra để cổng gửi lại);
	 *   gửi TopupSucceeded qua TopupEvents; trạng thái cuối CREDITED. IPN tới khi đã xong: trả DUPLICATE.
	 * - Không giữ transaction DB trong lúc gọi HTTP hay Kafka.
	 */
	public IpnResult handleIpn(String txnRef, BigDecimal amount, boolean success) {
		throw new UnsupportedOperationException("TODO: handleIpn");
	}
}
