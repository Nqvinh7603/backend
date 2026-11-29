package miniwallet.wallet.sharding;

/** Chọn shard (0 .. shards()-1) cho một tài khoản. Cùng accountId luôn ra cùng shard. */
public interface ShardRouter {

	int shardFor(long accountId);

	int shards();

	/** Băm 64 bit (bộ trộn của SplitMix64): id tuần tự vẫn rải đều. Không dùng Long.hashCode, nó gần như giữ nguyên id. */
	static long hash(long value) {
		long z = value + 0x9E3779B97F4A7C15L;
		z = (z ^ (z >>> 30)) * 0xBF58476D1CE4E5B9L;
		z = (z ^ (z >>> 27)) * 0x94D049BB133111EBL;
		return z ^ (z >>> 31);
	}
}
