package miniwallet.core.fee;

import miniwallet.core.Money;

public record FlatFee(Money fee) implements FeePolicy {

	@Override
	public Money feeFor(Money amount) {
		return fee;
	}
}
