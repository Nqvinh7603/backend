package miniwallet.bnpl;

import java.sql.Date;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BnplService {

	public record Installment(long id, int seq, long amount, LocalDate dueDate, String status) {
	}

	public record Purchase(long purchaseId, long accountId, long amount, List<Installment> installments) {
	}

	private final JdbcTemplate jdbc;
	private final Clock clock;

	public BnplService(JdbcTemplate jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	public long openWallet(long balance) {
		return jdbc.queryForObject("insert into wallet_account (balance) values (?) returning id", Long.class, balance);
	}

	public void openCreditLine(long accountId, long limit) {
		jdbc.update("insert into credit_line (account_id, credit_limit) values (?, ?)", accountId, limit);
	}

	public Map<String, Object> creditLine(long accountId) {
		List<Map<String, Object>> rows = jdbc.queryForList("select credit_limit as \"limit\", used, credit_limit - used as available from credit_line where account_id = ?", accountId);
		if (rows.isEmpty()) {
			throw new BnplException(HttpStatus.NOT_FOUND, "CREDIT_LINE_NOT_FOUND", "no credit line for account " + accountId);
		}
		return rows.getFirst();
	}

	/**
	 * TODO(labs wrapper-bigdecimal-va-string, datetime-timezone-cho-backend): giữ hạn mức (mua cùng lúc không được vượt;
	 * thiếu thì BnplException 422 CREDIT_LIMIT_EXCEEDED), lưu purchase và các installment (status DUE) theo
	 * Installments.split / dueDates. Ngày mua là ngày theo giờ Việt Nam (clock.getZone()); purchasedAt null là bây giờ.
	 */
	@Transactional
	public Purchase purchase(long accountId, long amount, int count, Instant purchasedAt) {
		throw new UnsupportedOperationException("TODO: purchase");
	}

	public Purchase find(long purchaseId) {
		Map<String, Object> row = jdbc.queryForMap("select account_id, amount from purchase where id = ?", purchaseId);
		List<Installment> installments = jdbc.query("select id, seq, amount, due_date, status from installment where purchase_id = ? order by seq",
				(rs, n) -> new Installment(rs.getLong("id"), rs.getInt("seq"), rs.getLong("amount"), rs.getDate("due_date").toLocalDate(), rs.getString("status")), purchaseId);
		return new Purchase(purchaseId, ((Number) row.get("account_id")).longValue(), ((Number) row.get("amount")).longValue(), installments);
	}
}
