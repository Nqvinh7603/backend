package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import miniwallet.wallet.sharding.ConsistentHashRouter;
import miniwallet.wallet.sharding.ModuloShardRouter;
import miniwallet.wallet.sharding.ShardRouter;
import org.junit.jupiter.api.Test;

/** Lab sharding-chon-shard-key-va-resharding: rải đều, cố định, và thêm shard thì bao nhiêu key phải chuyển. */
class ShardingAcceptanceTest {

	static final int KEYS = 100_000;

	@Test
	void moduloIsStableAndEven() {
		ShardRouter two = new ModuloShardRouter(2);
		assertThat(two.shardFor(42)).isEqualTo(two.shardFor(42));
		int[] counts = counts(two);
		assertThat(counts[0]).as("sequential ids still spread").isBetween(KEYS * 45 / 100, KEYS * 55 / 100);
	}

	@Test
	void moduloMovesAboutTwoThirdsWhenAddingAThirdShard() {
		double moved = moved(new ModuloShardRouter(2), new ModuloShardRouter(3));
		assertThat(moved).isBetween(0.60, 0.72);
	}

	@Test
	void consistentHashingMovesAboutOneThirdAndStaysEven() {
		ShardRouter two = new ConsistentHashRouter(2, 200);
		ShardRouter three = new ConsistentHashRouter(3, 200);
		assertThat(moved(two, three)).isBetween(0.25, 0.42);
		int[] counts = counts(three);
		for (int count : counts) {
			assertThat(count).isBetween(KEYS * 25 / 100, KEYS * 42 / 100);
		}
		for (long id = 1; id <= KEYS; id++) {
			int before = two.shardFor(id);
			int after = three.shardFor(id);
			if (before != after) {
				assertThat(after).as("keys only move to the new shard").isEqualTo(2);
			}
		}
	}

	static int[] counts(ShardRouter router) {
		int[] counts = new int[router.shards()];
		for (long id = 1; id <= KEYS; id++) {
			counts[router.shardFor(id)]++;
		}
		return counts;
	}

	static double moved(ShardRouter before, ShardRouter after) {
		int moved = 0;
		for (long id = 1; id <= KEYS; id++) {
			if (before.shardFor(id) != after.shardFor(id)) {
				moved++;
			}
		}
		return (double) moved / KEYS;
	}
}
