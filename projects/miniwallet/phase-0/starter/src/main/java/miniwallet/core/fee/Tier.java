package miniwallet.core.fee;

import java.math.BigDecimal;
import miniwallet.core.Money;

public enum Tier {

	STANDARD(new FlatFee(Money.vnd(1_100))),
	PREMIUM(new PercentFee(new BigDecimal("0.5"))),
	VIP(new NoFee());

	private final FeePolicy policy;

	Tier(FeePolicy policy) {
		this.policy = policy;
	}

	public FeePolicy policy() {
		return policy;
	}
}
