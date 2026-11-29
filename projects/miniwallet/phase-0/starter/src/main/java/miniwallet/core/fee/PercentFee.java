package miniwallet.core.fee;

import java.math.BigDecimal;
import miniwallet.core.Money;

/** percent = 0.5 nghĩa là 0,5%; làm tròn HALF_UP về 2 chữ số. */
public record PercentFee(BigDecimal percent) implements FeePolicy {

	@Override
	public Money feeFor(Money amount) {
		throw new UnsupportedOperationException("TODO: PercentFee.feeFor");
	}
}
