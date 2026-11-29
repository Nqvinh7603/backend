package miniwallet.wallet.transfer;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.math.BigDecimal;
import java.time.Instant;
import org.hibernate.annotations.Generated;

@Entity
public class LedgerEntry {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private Long accountId;

	@Column(nullable = false)
	private Long transferId;

	@Column(nullable = false)
	private BigDecimal amount;

	@Column(nullable = false)
	private BigDecimal balanceAfter;

	@Generated
	@Column(insertable = false, updatable = false)
	private Instant createdAt;

	protected LedgerEntry() {
	}

	public LedgerEntry(Long accountId, Long transferId, BigDecimal amount, BigDecimal balanceAfter) {
		this.accountId = accountId;
		this.transferId = transferId;
		this.amount = amount;
		this.balanceAfter = balanceAfter;
	}

	public Long getId() {
		return id;
	}

	public Long getTransferId() {
		return transferId;
	}

	public BigDecimal getAmount() {
		return amount;
	}

	public BigDecimal getBalanceAfter() {
		return balanceAfter;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}
}
