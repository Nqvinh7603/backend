package com.vinhnq.api.acquisition.application;

import com.vinhnq.api.acquisition.domain.Source;
import com.vinhnq.api.acquisition.domain.SourceStats;
import com.vinhnq.api.acquisition.persistence.AcquisitionRepository;
import com.vinhnq.api.shared.domain.HumanNavigation;
import com.vinhnq.api.shared.domain.ReaderAgent;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Landing counts from the browser beacon and (legacy) service calls, first-source attribution, and the admin report. */
@Service
@RequiredArgsConstructor
public class AcquisitionService {

	/** Report periods the admin page offers. */
	public static final List<Integer> PERIODS = List.of(1, 7, 30, 90);

	private final AcquisitionRepository repository;

	@Transactional
	public void countLanding(String source, String userAgent, String accept, String secFetchDest, String purpose,
			String secPurpose, String rsc) {
		if (!HumanNavigation.isHuman(userAgent, accept, secFetchDest, purpose, secPurpose, rsc)) {
			return;
		}
		recordLanding(source);
	}

	/** Browser beacon after the first page load ({@link com.vinhnq.api.acquisition.web.LandingBeaconController}). */
	@Transactional
	public void countLandingBeacon(String source, String userAgent) {
		countLandingBeacon(source, userAgent, Instant.now());
	}

	/** {@code at} is the Vietnam calendar day used for {@code landing_daily} (tests cross midnight). */
	@Transactional
	public void countLandingBeacon(String source, String userAgent, Instant at) {
		if (!ReaderAgent.isReader(userAgent)) {
			return;
		}
		recordLanding(source, LocalDate.ofInstant(at, LandingBeaconService.DAY_ZONE));
	}

	private void recordLanding(String source) {
		if (Source.isValid(source)) {
			repository.countLanding(source);
		}
	}

	private void recordLanding(String source, LocalDate day) {
		if (Source.isValid(source)) {
			repository.countLanding(source, day);
		}
	}

	/** Malformed cookie values are ignored. @return true when the source was stored for this member. */
	@Transactional
	public boolean attribute(long userId, String source) {
		return Source.isValid(source) && repository.attribute(userId, source);
	}

	@Transactional(readOnly = true)
	public List<SourceStats> stats(int days) {
		return repository.stats(PERIODS.contains(days) ? days : 30);
	}

}
