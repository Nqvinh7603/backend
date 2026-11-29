package miniwallet.wallet.transfer;

import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Long> {

	/** Keyset: trang sau bắt đầu ngay dưới id cuối của trang trước, không OFFSET. */
	List<LedgerEntry> findByAccountIdAndIdLessThanOrderByIdDesc(Long accountId, Long beforeId, Limit limit);
}
