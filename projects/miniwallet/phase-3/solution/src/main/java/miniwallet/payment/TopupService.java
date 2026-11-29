package miniwallet.payment;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Saga nạp tiền, mỗi bước một transaction cục bộ, trạng thái PENDING -> PAID -> CREDITED (hoặc FAILED):
 * 1. IPN SUCCESS: UPDATE ... WHERE status = 'PENDING' (chỉ một lượt thắng).
 * 2. Gọi wallet cộng tiền với key "topup-{txnRef}" (gọi lại an toàn).
 * 3. Gửi TopupSucceeded, rồi UPDATE ... WHERE status = 'PAID' -> CREDITED.
 * Hỏng ở 2 hoặc 3: topup kẹt ở PAID, IPN gửi lại sẽ làm tiếp từ bước 2. IPN trùng khi đã CREDITED: trả DUPLICATE, không làm gì.
 * Không giữ transaction DB trong lúc gọi HTTP hay Kafka.
 */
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

	public IpnResult handleIpn(String txnRef, BigDecimal amount, boolean success) {
		Topup topup = find(txnRef);
		if (topup.amount().compareTo(amount) != 0) {
			throw new PaymentException(HttpStatus.BAD_REQUEST, "AMOUNT_MISMATCH", "IPN amount " + amount + " != topup amount " + topup.amount());
		}
		if (!success) {
			int failed = move(txnRef, "PENDING", "FAILED");
			return failed == 1 ? IpnResult.OK : IpnResult.DUPLICATE;
		}
		move(txnRef, "PENDING", "PAID");
		if (!"PAID".equals(find(txnRef).status())) {
			return IpnResult.DUPLICATE;
		}
		wallet.credit(topup.accountId(), topup.amount(), "topup-" + txnRef);
		events.topupSucceeded(topup.accountId(), topup.amount(), txnRef);
		move(txnRef, "PAID", "CREDITED");
		return IpnResult.OK;
	}

	private int move(String txnRef, String from, String to) {
		return jdbc.update("update payment.topup set status = ?, updated_at = now() where txn_ref = ? and status = ?", to, txnRef, from);
	}
}
