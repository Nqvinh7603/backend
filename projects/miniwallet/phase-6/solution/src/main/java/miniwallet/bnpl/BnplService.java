package miniwallet.bnpl;

import java.sql.Date;
import java.sql.Timestamp;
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
	 * Giữ hạn mức bằng một UPDATE có điều kiện: hai lần mua cùng lúc không cùng thấy "còn đủ" (không đọc rồi mới ghi).
	 * Ngày mua tính theo giờ Việt Nam, không theo UTC.
	 */
	@Transactional
	public Purchase purchase(long accountId, long amount, int count, Instant purchasedAt) {
		creditLine(accountId);
		int reserved = jdbc.update("update credit_line set used = used + ? where account_id = ? and credit_limit - used >= ?", amount, accountId, amount);
		if (reserved == 0) {
			throw new BnplException(HttpStatus.UNPROCESSABLE_CONTENT, "CREDIT_LIMIT_EXCEEDED", "not enough credit for " + amount);
		}
		Instant at = purchasedAt != null ? purchasedAt : clock.instant();
		long purchaseId = jdbc.queryForObject("insert into purchase (account_id, amount, installments, purchased_at) values (?, ?, ?, ?) returning id", Long.class,
				accountId, amount, count, Timestamp.from(at));
		long[] parts = Installments.split(amount, count);
		List<LocalDate> dates = Installments.dueDates(LocalDate.ofInstant(at, clock.getZone()), count);
		for (int i = 0; i < count; i++) {
			jdbc.update("insert into installment (purchase_id, seq, amount, due_date) values (?, ?, ?, ?)", purchaseId, i + 1, parts[i], Date.valueOf(dates.get(i)));
		}
		return find(purchaseId);
	}

	public Purchase find(long purchaseId) {
		Map<String, Object> row = jdbc.queryForMap("select account_id, amount from purchase where id = ?", purchaseId);
		List<Installment> installments = jdbc.query("select id, seq, amount, due_date, status from installment where purchase_id = ? order by seq",
				(rs, n) -> new Installment(rs.getLong("id"), rs.getInt("seq"), rs.getLong("amount"), rs.getDate("due_date").toLocalDate(), rs.getString("status")), purchaseId);
		return new Purchase(purchaseId, ((Number) row.get("account_id")).longValue(), ((Number) row.get("amount")).longValue(), installments);
	}
}
