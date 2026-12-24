package com.vinhnq.api.incidentlab.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.fasterxml.jackson.annotation.JsonRawValue;
import com.vinhnq.api.incidentlab.application.IncidentLabService;
import com.vinhnq.api.incidentlab.domain.Attempt;
import com.vinhnq.api.incidentlab.domain.IncidentLab;
import com.vinhnq.api.incidentlab.domain.Scoring;
import com.vinhnq.api.incidentlab.domain.Text;
import com.vinhnq.api.incidentlab.domain.VerifyGrader;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Incident labs": on call for a simulated production incident. Behind {@link Flag#INCIDENT_LABS}: anyone else
 * gets 404 as if the feature did not exist (guests: 401 from the security chain). Inside it, each lab is a Pro Max
 * item (trials, 403 {@code max_required}: see {@link IncidentLabService}). The answer key (correct option,
 * explanation, postmortem, reference fix) only leaves the API after the member answered / finished.
 */
@RestController
@Tag(name = "Incident labs", description = "Simulated production incidents: diagnose, fix, verify in the sandbox")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class IncidentLabController {

	private final IncidentLabService service;

	private final FeatureFlags flags;

	@Operation(summary = "Labs with the member's progress")
	@GetMapping("/api/incident-labs")
	ResponseEntity<ListResponse> list(Authentication authentication) {
		long userId = allowed(authentication);
		return noStore(new ListResponse(service.list(userId).stream().map(ListItem::of).toList()));
	}

	@Operation(summary = "One lab: alert, code, checks, root-cause options (never the answer) and the latest attempt")
	@GetMapping("/api/incident-labs/{slug}")
	ResponseEntity<DetailResponse> get(Authentication authentication, @PathVariable String slug) {
		long userId = allowed(authentication);
		IncidentLabService.Detail detail = service.detail(userId, slug);
		return noStore(DetailResponse.of(detail.lab(), detail.attempt()));
	}

	@Operation(summary = "Pre-recorded metrics and logs of the incident")
	@GetMapping("/api/incident-labs/{slug}/telemetry")
	ResponseEntity<TelemetryResponse> telemetry(Authentication authentication, @PathVariable String slug) {
		IncidentLab lab = service.viewable(allowed(authentication), slug);
		// Static per release: the browser may keep it for a while (still private: the feature is gated).
		return ResponseEntity.ok()
			.cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
			.body(new TelemetryResponse(lab.metricsJson(), lab.logsJson()));
	}

	@Operation(summary = "Start an attempt (or resume the one in progress)")
	@PostMapping("/api/incident-labs/{slug}/attempts")
	ResponseEntity<AttemptBody> start(Authentication authentication, @PathVariable String slug) {
		long userId = allowed(authentication);
		Attempt attempt = service.start(userId, slug);
		return noStore(AttemptBody.of(service.lab(slug), attempt));
	}

	@Operation(summary = "Reveal the next hint (3 at most; each costs points)")
	@PostMapping("/api/incident-labs/attempts/{id}/hints")
	ResponseEntity<AttemptBody> hint(Authentication authentication, @PathVariable UUID id) {
		long userId = allowed(authentication);
		Attempt attempt = service.revealHint(userId, id);
		return noStore(AttemptBody.of(service.lab(attempt.slug()), attempt));
	}

	@Operation(summary = "Answer the root-cause question (once per attempt); the explanation comes back")
	@PostMapping("/api/incident-labs/attempts/{id}/root-cause")
	ResponseEntity<AttemptBody> answer(Authentication authentication, @PathVariable UUID id,
			@RequestBody AnswerBody body) {
		long userId = allowed(authentication);
		Attempt attempt = service.answer(userId, id, body == null ? null : body.option());
		return noStore(AttemptBody.of(service.lab(attempt.slug()), attempt));
	}

	@Operation(summary = "Queue a verification of the edited files in the sandbox")
	@PostMapping("/api/incident-labs/attempts/{id}/verifications")
	ResponseEntity<VerificationBody> verify(Authentication authentication, @PathVariable UUID id,
			@RequestBody VerifyBody body) {
		long userId = allowed(authentication);
		if (body == null || body.files() == null || body.files().size() > 20) {
			throw new InvalidInputException("files is required (at most 20)");
		}
		Map<String, String> files = new LinkedHashMap<>();
		for (FileBody file : body.files()) {
			if (file == null || file.path() == null || files.put(file.path(), file.content()) != null) {
				throw new InvalidInputException("Each file needs a distinct path");
			}
		}
		UUID runId = service.verify(userId, id, files);
		return noStore(verificationBody(service.verification(userId, id, runId)));
	}

	@Operation(summary = "State of a verification; graded per check once the sandbox is done")
	@GetMapping("/api/incident-labs/attempts/{id}/verifications/{runId}")
	ResponseEntity<VerificationBody> verification(Authentication authentication, @PathVariable UUID id,
			@PathVariable UUID runId) {
		long userId = allowed(authentication);
		return noStore(verificationBody(service.verification(userId, id, runId)));
	}

	@Operation(summary = "Close the incident: needs a passing verification and a root-cause answer; scores it")
	@PostMapping("/api/incident-labs/attempts/{id}/resolve")
	ResponseEntity<ResultBody> resolve(Authentication authentication, @PathVariable UUID id) {
		long userId = allowed(authentication);
		return noStore(ResultBody.of(service.resolve(userId, id)));
	}

	@Operation(summary = "Give up: score 0, the postmortem and the reference fix open")
	@PostMapping("/api/incident-labs/attempts/{id}/abandon")
	ResponseEntity<ResultBody> abandon(Authentication authentication, @PathVariable UUID id) {
		long userId = allowed(authentication);
		return noStore(ResultBody.of(service.abandon(userId, id)));
	}

	@Operation(summary = "Score, postmortem and reference fix of a finished attempt")
	@GetMapping("/api/incident-labs/attempts/{id}/result")
	ResponseEntity<ResultBody> result(Authentication authentication, @PathVariable UUID id) {
		long userId = allowed(authentication);
		return noStore(ResultBody.of(service.result(userId, id)));
	}

	private long allowed(Authentication authentication) {
		if (!flags.isEnabled(Flag.INCIDENT_LABS, authentication) || !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new NotFoundException("Not found");
		}
		return user.id();
	}

	private VerificationBody verificationBody(IncidentLabService.Verification v) {
		return new VerificationBody(v.id(), v.status().name(), v.position(), v.error(), v.result(),
				AttemptBody.of(service.lab(v.attempt().slug()), v.attempt()));
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	record ListResponse(List<ListItem> items) {
	}

	record ListItem(String slug, int order, String level, int minutes, String service, Text title, Text summary,
			String severity, Text alert, int attempts, Integer best, boolean active, Instant lastAt) {

		static ListItem of(IncidentLabService.Listed l) {
			IncidentLab lab = l.lab();
			return new ListItem(lab.slug(), lab.order(), lab.level().name(), lab.minutes(), lab.service(), lab.title(),
					lab.summary(), lab.alert().severity().name(), lab.alert().title(), l.progress().attempts(),
					l.progress().best(), l.progress().active(), l.progress().lastAt());
		}

	}

	record AlertBody(Text title, String severity, Instant startedAt, Text symptom, Text impact) {

		static AlertBody of(IncidentLab.Alert a) {
			return new AlertBody(a.title(), a.severity().name(), a.startedAt(), a.symptom(), a.impact());
		}

	}

	record LabFileBody(String path, boolean editable, String content) {
	}

	record CheckBody(String id, Text title) {
	}

	record OptionBody(String id, Text text) {
	}

	/** Without the correct option or its explanation (those come with an answer, in {@link AttemptBody}). */
	record QuestionBody(Text question, List<OptionBody> options) {
	}

	record DetailResponse(String slug, int order, String level, int minutes, String service, Text title, Text summary,
			AlertBody alert, List<LabFileBody> files, List<CheckBody> checks, int hintsTotal, QuestionBody rootCause,
			AttemptBody attempt) {

		static DetailResponse of(IncidentLab lab, Attempt attempt) {
			return new DetailResponse(lab.slug(), lab.order(), lab.level().name(), lab.minutes(), lab.service(),
					lab.title(), lab.summary(), AlertBody.of(lab.alert()),
					lab.files().stream().map(f -> new LabFileBody(f.path(), f.editable(), f.content())).toList(),
					lab.checks().stream().map(c -> new CheckBody(c.id(), c.title())).toList(), IncidentLab.HINTS,
					new QuestionBody(lab.rootCause().question(),
							lab.rootCause().options().stream().map(o -> new OptionBody(o.id(), o.text())).toList()),
					attempt == null ? null : AttemptBody.of(lab, attempt));
		}

	}

	record TelemetryResponse(@JsonRawValue String metrics, @JsonRawValue String logs) {
	}

	/**
	 * The member's answer, with the key once answered (one answer per attempt, so nothing to protect any more).
	 *
	 * @param wrong option id to the reason it is not the root cause
	 */
	record RootCauseAnswer(String chosen, boolean correct, String correctOption, Text explanation,
			Map<String, Text> wrong) {
	}

	/** {@code now}: server time, so the timer does not depend on the browser's clock. */
	record AttemptBody(UUID id, String slug, String status, Instant startedAt, Instant now, Instant fixedAt,
			Instant finishedAt, int hintsUsed, List<Text> hints, RootCauseAnswer rootCause, int verifyRuns,
			Integer score) {

		static AttemptBody of(IncidentLab lab, Attempt a) {
			RootCauseAnswer answer = a.answered() ? new RootCauseAnswer(a.rootCause(),
					Boolean.TRUE.equals(a.rootCauseCorrect()), lab.rootCause().correct(), lab.rootCause().explanation(),
					lab.rootCause().wrongReasons()) : null;
			return new AttemptBody(a.id(), a.slug(), a.status().name(), a.startedAt(), Instant.now(), a.fixedAt(),
					a.finishedAt(), a.hintsUsed(), lab.hints().subList(0, Math.min(a.hintsUsed(), lab.hints().size())),
					answer, a.verifyRuns(), a.score());
		}

	}

	record AnswerBody(String option) {
	}

	record FileBody(String path, String content) {
	}

	record VerifyBody(List<FileBody> files) {
	}

	record VerificationBody(UUID id, String status, long position, String error, VerifyGrader.Result result,
			AttemptBody attempt) {
	}

	record ScoreBody(int total, int rootCause, int fix, int time, int hints) {

		static ScoreBody of(Scoring.Score s) {
			return new ScoreBody(s.total(), s.rootCause(), s.fix(), s.time(), s.hints());
		}

	}

	record ResultBody(AttemptBody attempt, ScoreBody score, Text postmortem, List<LabFileBody> solution,
			List<IncidentLab.Related> related) {

		static ResultBody of(IncidentLabService.Finished f) {
			IncidentLab lab = f.lab();
			List<LabFileBody> solution = lab.solution()
				.entrySet()
				.stream()
				.map(e -> new LabFileBody(e.getKey(), true, e.getValue()))
				.sorted(Comparator.comparing(LabFileBody::path))
				.toList();
			return new ResultBody(AttemptBody.of(lab, f.attempt()), ScoreBody.of(f.score()), lab.postmortem(), solution,
					lab.related());
		}

	}

}
