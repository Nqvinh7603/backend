package miniwallet.core.fee;

import miniwallet.core.Money;

/** Cách tính phí chuyển; mỗi hạng khách mang một policy, không if/else theo hạng. */
public sealed interface FeePolicy permits FlatFee, PercentFee, NoFee {

	Money feeFor(Money amount);
}
