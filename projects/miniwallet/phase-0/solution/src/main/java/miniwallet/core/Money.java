package miniwallet.core;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

/** Số tiền bất biến: scale luôn là 2 nên 100.0 VND và 100.00 VND là một giá trị. */
public final class Money {

	private final BigDecimal amount;
	private final String currency;

	public Money(BigDecimal amount, String currency) {
		this.amount = Objects.requireNonNull(amount, "amount").setScale(2, RoundingMode.HALF_UP);
		this.currency = Objects.requireNonNull(currency, "currency");
	}

	public static Money vnd(String amount) {
		return new Money(new BigDecimal(amount), "VND");
	}

	public static Money vnd(long amount) {
		return new Money(BigDecimal.valueOf(amount), "VND");
	}

	public static Money zero(String currency) {
		return new Money(BigDecimal.ZERO, currency);
	}

	public BigDecimal amount() {
		return amount;
	}

	public String currency() {
		return currency;
	}

	public Money plus(Money other) {
		requireSameCurrency(other);
		return new Money(amount.add(other.amount), currency);
	}

	public Money minus(Money other) {
		requireSameCurrency(other);
		return new Money(amount.subtract(other.amount), currency);
	}

	public Money negate() {
		return new Money(amount.negate(), currency);
	}

	public boolean isPositive() {
		return amount.signum() > 0;
	}

	public boolean isLessThan(Money other) {
		requireSameCurrency(other);
		return amount.compareTo(other.amount) < 0;
	}

	private void requireSameCurrency(Money other) {
		if (!currency.equals(other.currency)) {
			throw new IllegalArgumentException("currency mismatch: " + currency + " vs " + other.currency);
		}
	}

	@Override
	public boolean equals(Object o) {
		return o instanceof Money other && amount.equals(other.amount) && currency.equals(other.currency);
	}

	@Override
	public int hashCode() {
		return Objects.hash(amount, currency);
	}

	@Override
	public String toString() {
		return amount.toPlainString() + " " + currency;
	}
}
