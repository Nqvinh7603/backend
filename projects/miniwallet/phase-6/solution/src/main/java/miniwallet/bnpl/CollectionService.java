package miniwallet.bnpl;

import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Thu các kỳ đến hạn. Chạy hai lần, hay hai node chạy cùng lúc, vẫn không trừ tiền hai lần vì:
 * 1. trừ ví với key cố định "installment-{id}" (ví thật: Idempotency-Key; ở đây: PRIMARY KEY của wallet_debit);
 * 2. UPDATE installment ... WHERE status IN ('DUE','OVERDUE'): 0 dòng nghĩa là lượt khác đã thu.
 * Mỗi kỳ một transaction riêng: một kỳ lỗi không kéo cả lô.
 */
@Service
public class CollectionService {

	public record Report(int paid, int unpaid) {
	}

	private record Due(long id, long accountId, long amount, LocalDate dueDate) {
	}

	private final JdbcTemplate jdbc;
	private final TransactionTemplate tx;

	public CollectionService(JdbcTemplate jdbc, TransactionTemplate tx) {
		this.jdbc = jdbc;
		this.tx = tx;
	}

	public Report collectDue(LocalDate today) {
		List<Due> due = jdbc.query("""
				select i.id, p.account_id, i.amount, i.due_date from installment i join purchase p on p.id = i.purchase_id
				where i.status in ('DUE', 'OVERDUE') and i.due_date <= ? order by i.due_date, i.id""",
				(rs, n) -> new Due(rs.getLong("id"), rs.getLong("account_id"), rs.getLong("amount"), rs.getDate("due_date").toLocalDate()), Date.valueOf(today));
		int paid = 0;
		int unpaid = 0;
		for (Due installment : due) {
			if (Boolean.TRUE.equals(tx.execute(status -> collect(installment, today)))) {
				paid++;
			}
			else {
				unpaid++;
			}
		}
		return new Report(paid, unpaid);
	}

	private boolean collect(Due installment, LocalDate today) {
		String key = "installment-" + installment.id();
		int claimed = jdbc.update("insert into wallet_debit (idem_key, account_id, amount) values (?, ?, ?) on conflict do nothing", key, installment.accountId(), installment.amount());
		if (claimed == 1) {
			int debited = jdbc.update("update wallet_account set balance = balance - ? where id = ? and balance >= ?", installment.amount(), installment.accountId(), installment.amount());
			if (debited == 0) {
				jdbc.update("delete from wallet_debit where idem_key = ?", key);
				if (installment.dueDate().isBefore(today)) {
					jdbc.update("update installment set status = 'OVERDUE' where id = ? and status = 'DUE'", installment.id());
				}
				return false;
			}
		}
		int marked = jdbc.update("update installment set status = 'PAID', paid_at = now() where id = ? and status in ('DUE', 'OVERDUE')", installment.id());
		if (marked == 1) {
			jdbc.update("update credit_line set used = used - ? where account_id = ?", installment.amount(), installment.accountId());
		}
		return true;
	}
}
