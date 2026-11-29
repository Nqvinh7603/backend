package miniwallet.wallet.sharding;

/**
 * TODO(lab sharding-chon-shard-key-va-resharding): vòng băm nhất quán, mỗi shard virtualNodes điểm trên vòng (TreeMap,
 * ceilingEntry). Thêm shard thứ ba thì chỉ khoảng 1/3 số key chuyển, và chỉ chuyển sang shard mới.
 */
public final class ConsistentHashRouter implements ShardRouter {

	private final int shards;

	public ConsistentHashRouter(int shards, int virtualNodes) {
		this.shards = shards;
	}

	@Override
	public int shardFor(long accountId) {
		throw new UnsupportedOperationException("TODO: shardFor");
	}

	@Override
	public int shards() {
		return shards;
	}
}
