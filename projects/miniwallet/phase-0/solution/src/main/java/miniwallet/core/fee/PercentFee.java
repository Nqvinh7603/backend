package miniwallet.core.fee;

import java.math.BigDecimal;
import java.math.RoundingMode;
import miniwallet.core.Money;

/** percent = 0.5 nghĩa là 0,5%; làm tròn HALF_UP về 2 chữ số. */
public record PercentFee(BigDecimal percent) implements FeePolicy {

	@Override
	public Money feeFor(Money amount) {
		BigDecimal fee = amount.amount().multiply(percent).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
		return new Money(fee, amount.currency());
	}
}
