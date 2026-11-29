package miniwallet.wallet.transfer;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Long> {

	// TODO(lab database-phan-3): truy vấn lịch sử một tài khoản theo keyset (id < cursor, mới nhất trước), không OFFSET,
	// và một migration V2 thêm index phù hợp.
}
