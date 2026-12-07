package com.vinhnq.api.dossier.web;

import com.fasterxml.jackson.annotation.JsonRawValue;
import com.vinhnq.api.dossier.application.DossierService;
import com.vinhnq.api.dossier.domain.DossierViews.Dossier;
import com.vinhnq.api.dossier.domain.DossierViews.DossierList;
import com.vinhnq.api.dossier.domain.DossierViews.SaveOutcome;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.SessionUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/**
 * "Dự án của tôi" (/me/projects): a signed-in member's private project dossiers. Session + CSRF only; responses are
 * private and never cached. A save replaces the whole document if {@code baseVersion} is current, else 409 with the
 * stored dossier so the browser can offer to reload.
 */
@RestController
@RequestMapping(DossierController.PATH)
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class DossierController {

	static final String PATH = "/api/me/projects";

	private final DossierService dossiers;

	record NewDossier(String title, @NotNull JsonNode data, Integer pitchWords) {
	}

	record SaveDossier(@NotNull @Positive Long baseVersion, String title, @NotNull JsonNode data, Integer pitchWords) {
	}

	/** {@code data} goes out as the stored JSON, untouched. */
	record DossierResponse(long id, String title, @JsonRawValue String data, long version, Instant createdAt,
			Instant updatedAt, boolean readOnly) {

		static DossierResponse from(Dossier d) {
			return new DossierResponse(d.id(), d.title(), d.data(), d.version(), d.createdAt(), d.updatedAt(),
					d.readOnly());
		}

	}

	record SavedResponse(long version, Instant updatedAt) {
	}

	@GetMapping
	ResponseEntity<DossierList> list(@AuthenticationPrincipal SessionUser me) {
		return noStore(HttpStatus.OK, dossiers.list(me.id()));
	}

	/** 201, or 403 {@code dossier_limit} when the plan's cap is reached (1 free, 20 Pro). */
	@PostMapping
	ResponseEntity<DossierResponse> create(@AuthenticationPrincipal SessionUser me, @Valid @RequestBody NewDossier body) {
		var content = DossierDocuments.parse(body.data(), body.pitchWords());
		return noStore(HttpStatus.CREATED, DossierResponse.from(dossiers.create(me.id(), body.title(), content)));
	}

	@GetMapping("/{id}")
	ResponseEntity<DossierResponse> get(@AuthenticationPrincipal SessionUser me, @PathVariable long id) {
		return noStore(HttpStatus.OK, DossierResponse.from(dossiers.get(me.id(), id)));
	}

	@PutMapping("/{id}")
	ResponseEntity<?> save(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@Valid @RequestBody SaveDossier body) {
		var content = DossierDocuments.parse(body.data(), body.pitchWords());
		return switch (dossiers.save(me.id(), id, body.baseVersion(), body.title(), content)) {
			case SaveOutcome.Saved saved -> noStore(HttpStatus.OK,
					new SavedResponse(saved.current().version(), saved.current().updatedAt()));
			case SaveOutcome.Conflict conflict -> ResponseEntity.status(HttpStatus.CONFLICT)
				.cacheControl(CacheControl.noStore())
				.contentType(MediaType.APPLICATION_PROBLEM_JSON)
				.body(conflictProblem(conflict.current()));
		};
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser me, @PathVariable long id) {
		dossiers.delete(me.id(), id);
	}

	private static ProblemDetail conflictProblem(Dossier current) {
		ProblemDetail problem = Problems.of(HttpStatus.CONFLICT, "conflict",
				"The dossier was saved from another tab or device; reload it and redo the change");
		problem.setProperty("current", DossierResponse.from(current));
		return problem;
	}

	private static <T> ResponseEntity<T> noStore(HttpStatus status, T body) {
		return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
	}

}
