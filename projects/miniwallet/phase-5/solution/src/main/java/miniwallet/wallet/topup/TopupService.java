package miniwallet.wallet.topup;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Requirement nạp tiền (POST /topups), mỗi dòng có một test Given/When/Then:
 * R1 số tiền 10.000 đến 50.000.000 VND; R2 cùng clientRequestId trả lại đúng giao dịch cũ;
 * R3 tổng nạp một tài khoản trong một ngày (giờ Việt Nam) tối đa 100.000.000 VND; R4 giao dịch PENDING hết hạn sau 15 phút.
 */
@Service
public class TopupService {

	public record Topup(long topupId, long accountId, BigDecimal amount, String status, Instant createdAt, Instant expiresAt) {
	}

	public record Created(Topup topup, boolean replay) {
	}

	private final Clock clock;
	private final BigDecimal min;
	private final BigDecimal max;
	private final BigDecimal dailyLimit;
	private final Duration ttl;
	private final Counter accepted;
	private final Counter rejected;
	private final AtomicLong ids = new AtomicLong();
	private final Map<String, Topup> byClientRequest = new ConcurrentHashMap<>();
	private final Map<String, BigDecimal> dailyTotals = new ConcurrentHashMap<>();

	public TopupService(Clock clock, MeterRegistry meters, @Value("${miniwallet.topup.min}") BigDecimal min, @Value("${miniwallet.topup.max}") BigDecimal max,
			@Value("${miniwallet.topup.daily-limit}") BigDecimal dailyLimit, @Value("${miniwallet.topup.ttl}") Duration ttl) {
		this.clock = clock;
		this.min = min;
		this.max = max;
		this.dailyLimit = dailyLimit;
		this.ttl = ttl;
		this.accepted = Counter.builder("miniwallet.topups.accepted").description("Topups accepted").register(meters);
		this.rejected = Counter.builder("miniwallet.topups.rejected").description("Topups rejected by a rule").register(meters);
	}

	public synchronized Created create(long accountId, BigDecimal amount, String clientRequestId) {
		Topup existing = byClientRequest.get(clientRequestId);
		if (existing != null) {
			return new Created(existing, true);
		}
		if (amount.compareTo(min) < 0 || amount.compareTo(max) > 0) {
			rejected.increment();
			throw new TopupRejectedException(400, "AMOUNT_OUT_OF_RANGE", "amount must be between " + min.toPlainString() + " and " + max.toPlainString());
		}
		String day = accountId + "@" + LocalDate.now(clock);
		BigDecimal total = dailyTotals.getOrDefault(day, BigDecimal.ZERO).add(amount);
		if (total.compareTo(dailyLimit) > 0) {
			rejected.increment();
			throw new TopupRejectedException(422, "DAILY_LIMIT_EXCEEDED", "daily topup limit is " + dailyLimit.toPlainString());
		}
		dailyTotals.put(day, total);
		Instant now = clock.instant();
		Topup topup = new Topup(ids.incrementAndGet(), accountId, amount, "PENDING", now, now.plus(ttl));
		byClientRequest.put(clientRequestId, topup);
		accepted.increment();
		return new Created(topup, false);
	}
}
