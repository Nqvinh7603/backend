package miniwallet.wallet.account;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.math.BigDecimal;

@Entity
public class Account {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private String owner;

	@Column(nullable = false)
	private String currency = "VND";

	@Column(nullable = false)
	private BigDecimal balance;

	protected Account() {
	}

	public Account(String owner, BigDecimal openingBalance) {
		this.owner = owner;
		this.balance = openingBalance;
	}

	public Long getId() {
		return id;
	}

	public String getOwner() {
		return owner;
	}

	public String getCurrency() {
		return currency;
	}

	public BigDecimal getBalance() {
		return balance;
	}

	public void debit(BigDecimal amount) {
		balance = balance.subtract(amount);
	}

	public void credit(BigDecimal amount) {
		balance = balance.add(amount);
	}
}
