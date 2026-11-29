package miniwallet.wallet.sharding;

import java.util.Map;
import java.util.TreeMap;

/**
 * Vòng băm nhất quán: mỗi shard đặt virtualNodes điểm trên vòng, key thuộc điểm đầu tiên theo chiều kim đồng hồ.
 * Thêm shard thứ n+1 chỉ lấy khoảng 1/(n+1) số key (2 -> 3: ~33%), phần còn lại đứng yên.
 */
public final class ConsistentHashRouter implements ShardRouter {

	private final TreeMap<Long, Integer> ring = new TreeMap<>();
	private final int shards;

	public ConsistentHashRouter(int shards, int virtualNodes) {
		if (shards < 1 || virtualNodes < 1) {
			throw new IllegalArgumentException("shards and virtualNodes must be >= 1");
		}
		this.shards = shards;
		for (int shard = 0; shard < shards; shard++) {
			for (int v = 0; v < virtualNodes; v++) {
				ring.put(ShardRouter.hash(((long) shard << 32) | v), shard);
			}
		}
	}

	@Override
	public int shardFor(long accountId) {
		Map.Entry<Long, Integer> owner = ring.ceilingEntry(ShardRouter.hash(accountId));
		return (owner != null ? owner : ring.firstEntry()).getValue();
	}

	@Override
	public int shards() {
		return shards;
	}
}
