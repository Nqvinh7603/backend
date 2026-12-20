package com.vinhnq.api.acquisition.web;

import com.vinhnq.api.acquisition.application.AcquisitionService;
import com.vinhnq.api.acquisition.domain.SourceStats;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Acquisition", description = "Landing counts from the web proxy and the admin sources report")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AcquisitionController {

	private final AcquisitionService acquisition;

	record Landing(String source, String userAgent, String accept, String secFetchDest, String purpose,
			String secPurpose, String rsc) {
	}

	/** Web proxy only (X-Content-Token): one new browser arrived from {@code source}. Unknown formats are ignored. */
	@PostMapping("/api/internal/landings")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void landing(@RequestBody Landing body) {
		acquisition.countLanding(body.source(), body.userAgent(), body.accept(), body.secFetchDest(), body.purpose(),
				body.secPurpose(), body.rsc());
	}

	record Report(int days, List<SourceStats> rows) {
	}

	@GetMapping("/api/admin/acquisition")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<Report> report(@RequestParam(defaultValue = "30") int days) {
		int period = AcquisitionService.PERIODS.contains(days) ? days : 30;
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Report(period, acquisition.stats(period)));
	}

}
