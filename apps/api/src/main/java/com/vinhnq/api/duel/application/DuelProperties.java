package com.vinhnq.api.duel.application;

import com.vinhnq.api.duel.domain.DuelSettings;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * "Đấu nhanh 1v1" (app.duel). Defaults are the owner-approved rules; tests shorten the timers.
 * @param createPerHour rooms one member may open per hour (rematches included)
 * @param messagesPer10s socket messages (answers, pings) one connection may send per 10 seconds
 * @param quickWait quick match gives up after this
 * @param presenceTtl a connection counts as open this long after its last refresh
 */
@ConfigurationProperties("app.duel")
public record DuelProperties(Integer questions, Duration questionTime, Duration revealTime, Duration countdown,
		Duration reconnectGrace, Duration waitingTime, Duration maxTime, Integer createPerHour, Integer messagesPer10s,
		Duration quickWait, Duration presenceTtl) {

	public DuelProperties {
		DuelSettings d = DuelSettings.DEFAULT;
		questions = questions == null ? d.questions() : questions;
		questionTime = questionTime == null ? d.questionTime() : questionTime;
		revealTime = revealTime == null ? d.revealTime() : revealTime;
		countdown = countdown == null ? d.countdown() : countdown;
		reconnectGrace = reconnectGrace == null ? d.reconnectGrace() : reconnectGrace;
		waitingTime = waitingTime == null ? d.waitingTime() : waitingTime;
		maxTime = maxTime == null ? d.maxTime() : maxTime;
		createPerHour = createPerHour == null ? 20 : createPerHour;
		messagesPer10s = messagesPer10s == null ? 30 : messagesPer10s;
		quickWait = quickWait == null ? Duration.ofSeconds(30) : quickWait;
		presenceTtl = presenceTtl == null ? Duration.ofSeconds(5) : presenceTtl;
	}

	public DuelSettings settings() {
		return new DuelSettings(questions, questionTime, revealTime, countdown, reconnectGrace, waitingTime, maxTime);
	}

}
