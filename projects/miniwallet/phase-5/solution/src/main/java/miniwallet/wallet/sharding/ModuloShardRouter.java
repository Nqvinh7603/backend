package miniwallet.wallet.sharding;

/** hash(accountId) % n: đều và đơn giản, nhưng đổi n thì khoảng (n-1)/n số key đổi shard (2 -> 3: ~67%). */
public record ModuloShardRouter(int shards) implements ShardRouter {

	public ModuloShardRouter {
		if (shards < 1) {
			throw new IllegalArgumentException("shards must be >= 1");
		}
	}

	@Override
	public int shardFor(long accountId) {
		return (int) Math.floorMod(ShardRouter.hash(accountId), (long) shards);
	}
}
