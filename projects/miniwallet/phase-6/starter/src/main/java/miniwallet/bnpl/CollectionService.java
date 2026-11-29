package miniwallet.bnpl;

import java.time.LocalDate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Thu các kỳ đến hạn. */
@Service
public class CollectionService {

	public record Report(int paid, int unpaid) {
	}

	private final JdbcTemplate jdbc;
	private final TransactionTemplate tx;

	public CollectionService(JdbcTemplate jdbc, TransactionTemplate tx) {
		this.jdbc = jdbc;
		this.tx = tx;
	}

	/**
	 * TODO(lab lap-lich-job-phan-tan-quartz-cluster): thu mọi kỳ DUE/OVERDUE có due_date <= today.
	 * - Trừ ví (wallet_account.balance) và ghi wallet_debit với key cố định "installment-{id}".
	 * - Kỳ thu được: PAID, trả lại hạn mức (credit_line.used giảm). Ví thiếu tiền: không trừ; quá hạn (due_date < today) thì OVERDUE.
	 * - Hai lượt chạy cùng lúc, hay chạy lại, vẫn trừ mỗi kỳ đúng một lần.
	 */
	public Report collectDue(LocalDate today) {
		throw new UnsupportedOperationException("TODO: collectDue");
	}
}
