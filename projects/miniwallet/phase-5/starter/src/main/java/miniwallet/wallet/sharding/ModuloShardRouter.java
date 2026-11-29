package miniwallet.wallet.sharding;

/** TODO(lab sharding-chon-shard-key-va-resharding): hash(accountId) % n. Đếm xem 2 -> 3 shard thì bao nhiêu key phải chuyển. */
public record ModuloShardRouter(int shards) implements ShardRouter {

	public ModuloShardRouter {
		if (shards < 1) {
			throw new IllegalArgumentException("shards must be >= 1");
		}
	}

	@Override
	public int shardFor(long accountId) {
		throw new UnsupportedOperationException("TODO: hash(accountId) % shards");
	}
}
