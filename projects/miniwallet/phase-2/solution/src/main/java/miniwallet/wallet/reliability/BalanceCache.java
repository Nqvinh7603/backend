package miniwallet.wallet.reliability;

import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Cache-aside cho số dư: đọc cache, trượt thì đọc DB rồi ghi cache. Ghi DB xong thì XOÁ key SAU KHI COMMIT: xoá trước
 * commit thì một request đọc chen vào giữa sẽ nạp lại số dư cũ. TTL có jitter để các key không hết hạn cùng lúc.
 */
@Component
public class BalanceCache {

	private final StringRedisTemplate redis;
	private final Duration ttl;

	public BalanceCache(StringRedisTemplate redis, @Value("${miniwallet.cache.balance-ttl:60s}") Duration ttl) {
		this.redis = redis;
		this.ttl = ttl;
	}

	public static String key(long accountId) {
		return "balance:" + accountId;
	}

	public Optional<String> get(long accountId) {
		return Optional.ofNullable(redis.opsForValue().get(key(accountId)));
	}

	public void put(long accountId, String balance) {
		long jitterMillis = ThreadLocalRandom.current().nextLong(ttl.toMillis() / 10 + 1);
		redis.opsForValue().set(key(accountId), balance, ttl.plusMillis(jitterMillis));
	}

	public void evictAfterCommit(long... accountIds) {
		Runnable evict = () -> {
			for (long id : accountIds) {
				redis.delete(key(id));
			}
		};
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					evict.run();
				}
			});
		}
		else {
			evict.run();
		}
	}
}
