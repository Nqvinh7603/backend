package miniwallet.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Lab: bat-bien-equals-hashcode-va-final. */
class MoneyAcceptanceTest {

	@Test
	void equalValuesAreEqualAndShareAHashCode() {
		Money a = new Money(new BigDecimal("100.00"), "VND");
		Money same = new Money(new BigDecimal("100.00"), "VND");
		assertThat(a).isEqualTo(same);
		assertThat(a.hashCode()).isEqualTo(same.hashCode());
	}

	@Test
	void scaleDoesNotMatterInAHashSet() {
		Set<Money> set = new HashSet<>();
		set.add(new Money(new BigDecimal("100.00"), "VND"));
		set.add(new Money(new BigDecimal("100.0"), "VND"));
		assertThat(set).hasSize(1);
		assertThat(set.contains(new Money(new BigDecimal("100"), "VND"))).isTrue();
	}

	@Test
	void differentCurrencyIsADifferentValue() {
		assertThat(Money.vnd("100")).isNotEqualTo(new Money(new BigDecimal("100"), "USD"));
	}

	@Test
	void arithmeticReturnsNewObjects() {
		Money a = Money.vnd("100");
		Money sum = a.plus(Money.vnd("50.5"));
		assertThat(sum).isEqualTo(Money.vnd("150.50"));
		assertThat(a).isEqualTo(Money.vnd("100"));
		assertThat(sum.minus(Money.vnd("200")).isPositive()).isFalse();
	}

	@Test
	void mixingCurrenciesIsRejected() {
		assertThatThrownBy(() -> Money.vnd("1").plus(new Money(BigDecimal.ONE, "USD"))).isInstanceOf(IllegalArgumentException.class);
	}
}
