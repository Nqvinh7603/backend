package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.NotebookService;
import com.vinhnq.api.pro.domain.NotebookGrant;
import com.vinhnq.api.pro.web.Views.UserBody;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admin: who owns which notebook (paid or given), and giving one by hand. Notebook orders are in the Pro orders list. */
@RestController
@Tag(name = "Admin: Notebooks", description = "Notebook grants")
@RequestMapping("/api/admin/notebooks")
@PreAuthorize("hasAuthority('PERM_members.approve')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminNotebookController {

	private final CurrentUser currentUser;

	private final NotebookService notebooks;

	/** {@code source}: PAYMENT (then {@code orderCode}) or MANUAL. */
	record GrantRow(UserBody user, String notebook, String source, String orderCode, String note, Instant createdAt) {

		static GrantRow of(NotebookGrant g) {
			return new GrantRow(UserBody.of(g.user()), g.notebook(), g.source(), g.orderCode(), g.note(),
					g.createdAt());
		}

	}

	/** Latest grants (at most {@link NotebookService#ADMIN_LIMIT}), of one member when {@code userId} is given. */
	@GetMapping("/grants")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	List<GrantRow> grants(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) Long userId) {
		return notebooks.grants(currentUser.actor(principal), userId).stream().map(GrantRow::of).toList();
	}

	/** {@code notebook}: a notebook id, or {@code all}. */
	record GrantBody(@NotBlank @Size(max = 320) String email, @NotBlank @Size(max = 32) String notebook,
			@Size(max = 500) String note) {
	}

	/** {@code granted}: the notebooks this call added (empty when the member already had them). */
	record GrantedBody(long userId, String email, List<String> granted) {
	}

	@PostMapping("/grants")
	@ResponseStatus(HttpStatus.CREATED)
	GrantedBody grant(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody GrantBody body) {
		NotebookService.Granted g = notebooks.grant(currentUser.actor(principal), body.email(), body.notebook(),
				body.note());
		return new GrantedBody(g.userId(), g.email(), g.granted());
	}

}
