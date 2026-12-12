package com.vinhnq.api.aiinterview.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Tokens of one Claude call (summed over every attempt when a server-side fallback ran) and what they cost.
 * {@code input} is the uncached input only; cache writes and reads are separate, as the API reports them.
 */
public record TokenUsage(long input, long output, long cacheWrite, long cacheRead) {

	public static final TokenUsage NONE = new TokenUsage(0, 0, 0, 0);

	private static final BigDecimal MILLION = BigDecimal.valueOf(1_000_000);

	public TokenUsage plus(TokenUsage other) {
		return new TokenUsage(input + other.input, output + other.output, cacheWrite + other.cacheWrite,
				cacheRead + other.cacheRead);
	}

	/** USD, 6 decimals: each token class at its price per million tokens. */
	public BigDecimal cost(Prices prices) {
		BigDecimal total = BigDecimal.valueOf(input)
			.multiply(prices.input())
			.add(BigDecimal.valueOf(output).multiply(prices.output()))
			.add(BigDecimal.valueOf(cacheWrite).multiply(prices.cacheWrite()))
			.add(BigDecimal.valueOf(cacheRead).multiply(prices.cacheRead()));
		return total.divide(MILLION, 6, RoundingMode.HALF_UP);
	}

	/** USD per million tokens. */
	public record Prices(BigDecimal input, BigDecimal output, BigDecimal cacheWrite, BigDecimal cacheRead) {
	}

}
