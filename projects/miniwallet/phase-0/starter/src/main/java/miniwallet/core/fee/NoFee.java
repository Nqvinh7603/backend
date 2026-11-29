package miniwallet.core.fee;

import miniwallet.core.Money;

public record NoFee() implements FeePolicy {

	@Override
	public Money feeFor(Money amount) {
		throw new UnsupportedOperationException("TODO: NoFee.feeFor");
	}
}
