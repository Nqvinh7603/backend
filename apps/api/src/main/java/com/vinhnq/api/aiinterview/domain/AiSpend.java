package com.vinhnq.api.aiinterview.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** This month's AI spend for the admin panel: totals, the cap, the kill switch and the heaviest users. */
public record AiSpend(LocalDate month, BigDecimal costUsd, BigDecimal capUsd, BigDecimal todayUsd,
		BigDecimal dailyCapUsd, int calls, int refusals, boolean paused,
		boolean configured, String model, List<TopUser> topUsers, Chat chat) {

	/** "Hỏi Otto" share of the totals above: this month's chat calls and cost, today's cost vs chat's daily cap. */
	public record Chat(String model, int calls, int refusals, BigDecimal costUsd, BigDecimal todayUsd,
			BigDecimal dailyCapUsd) {
	}

	public record TopUser(long userId, String email, String name, int calls, BigDecimal costUsd) {
	}

	public BigDecimal averageUsd() {
		return calls == 0 ? BigDecimal.ZERO : costUsd.divide(BigDecimal.valueOf(calls), 6, java.math.RoundingMode.HALF_UP);
	}

}
