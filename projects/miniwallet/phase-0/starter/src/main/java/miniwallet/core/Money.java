package miniwallet.core;

import java.math.BigDecimal;
import java.util.Objects;

/**
 * Số tiền bất biến. TODO(lab bat-bien-equals-hashcode-va-final): chuẩn hoá scale về 2, viết equals/hashCode,
 * plus/minus trả object mới và từ chối hai loại tiền khác nhau.
 */
public final class Money {

	private final BigDecimal amount;
	private final String currency;

	public Money(BigDecimal amount, String currency) {
		this.amount = Objects.requireNonNull(amount, "amount"); // TODO: setScale(2, RoundingMode.HALF_UP)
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
		throw new UnsupportedOperationException("TODO: plus");
	}

	public Money minus(Money other) {
		throw new UnsupportedOperationException("TODO: minus");
	}

	public Money negate() {
		return new Money(amount.negate(), currency);
	}

	public boolean isPositive() {
		return amount.signum() > 0;
	}

	public boolean isLessThan(Money other) {
		return amount.compareTo(other.amount) < 0;
	}

	// TODO: equals và hashCode (so amount và currency)

	@Override
	public String toString() {
		return amount.toPlainString() + " " + currency;
	}
}
