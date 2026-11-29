package miniwallet.wallet.account;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AccountRepository extends JpaRepository<Account, Long> {

	// TODO(lab transaction-isolation-locking): một hàm đọc account kèm khoá dòng (SELECT ... FOR UPDATE)
	// để hai lệnh chuyển cùng lúc không ghi đè số dư của nhau.
}
