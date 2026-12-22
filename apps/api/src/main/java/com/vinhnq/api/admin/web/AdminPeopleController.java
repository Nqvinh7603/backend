package com.vinhnq.api.admin.web;

import com.vinhnq.api.admin.application.AdminPeopleService;
import com.vinhnq.api.admin.application.PersonDetailService;
import com.vinhnq.api.admin.domain.PeopleCounts;
import com.vinhnq.api.admin.domain.PeopleFilter;
import com.vinhnq.api.admin.domain.PeopleQuery;
import com.vinhnq.api.admin.domain.PeopleQuery.PeopleSearch;
import com.vinhnq.api.admin.domain.PeopleSort;
import com.vinhnq.api.admin.domain.PeoplePage;
import com.vinhnq.api.admin.domain.Person;
import com.vinhnq.api.admin.domain.PersonDetail;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Tag(name = "Admin: people", description = "Users joined with role, Pro, newsletter opt-in and signup source")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminPeopleController {

	private final AdminPeopleService people;

	private final PersonDetailService details;

	/**
	 * Newest account first. Follow {@code next} (keyset) for the following page, or pass {@code offset} to jump to a
	 * numbered page, as GET /api/admin/content does. {@code filter}: all (default), pro, consented (alias newsletter), admins.
	 * {@code role} (role key) and {@code status} narrow every tab. {@code total} is the row count of the current
	 * filter; {@code counts} has every tab for the same search. {@code plan} (pro = any live plan, max, pro_tier,
	 * lifetime, notebook, free; paid / gifted for old links), {@code source} (paid, gifted, earned) and {@code consent}
	 * (yes, no) narrow the search like {@code role}, so they scope the counts too. {@code online=true} keeps people with a
	 * heartbeat in the last 2 minutes, most recent first (page with {@code offset}). {@code sort}
	 * (joined, active or learned + _desc / _asc) orders by a column; it pages with {@code offset} only, so a cursor is a 400.
	 */
	@GetMapping("/api/admin/people")
	@PreAuthorize("hasAuthority('PERM_users.read')")
	PeopleResponse list(@RequestParam(required = false) String query, @RequestParam(required = false) String filter,
			@RequestParam(required = false) String role, @RequestParam(required = false) String status,
			@RequestParam(required = false) String plan, @RequestParam(required = false) String consent,
			@RequestParam(required = false) String source, @RequestParam(defaultValue = "false") boolean online,
			@RequestParam(required = false) String sort, @RequestParam(required = false) String cursor, @RequestParam(defaultValue = "0") @Min(0) int offset,
			@RequestParam(defaultValue = "200") @Min(1) @Max(1000) int size) {
		PeopleSort order = sort(sort);
		if (order != null && cursor != null && !cursor.isBlank()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A sorted list pages with offset");
		}
		PeoplePage page = people.page(new PeopleQuery(new PeopleSearch(query, roleKey(role),
				status(status), plan(plan), consent(consent), online, source(source)), PeopleFilter.parse(filter), order, afterId(cursor), offset, size));
		return new PeopleResponse(page.items(), page.nextAfterId() == null ? null : page.nextAfterId().toString(),
				page.total(), page.counts());
	}

	/**
	 * Read-only activity summary of one account (support, abuse prevention), OWNER only: users.detail is
	 * owner-only (OWNER comes only from OWNER_EMAILS). Admins and editors get 403 even with users.read. Every view is audited
	 * ({@code people.detail.view}, target {@code user:<id>}). {@code lang} (vi, en) picks catalog titles. 404 when the
	 * user does not exist.
	 */
	@GetMapping("/api/admin/people/{id}/detail")
	@PreAuthorize("hasAuthority('PERM_users.detail')")
	PersonDetail detail(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@RequestParam(defaultValue = "vi") String lang) {
		return details.view(principal.id(), id, "en".equalsIgnoreCase(lang) ? "en" : "vi");
	}

	private static String roleKey(String role) {
		return role == null || role.isBlank() ? null : role.strip().toUpperCase(Locale.ROOT);
	}

	/** ACTIVE or DISABLED (app_user.status); anything else is a 400, like the users list. */
	private static String status(String status) {
		if (status == null || status.isBlank()) {
			return null;
		}
		String value = status.strip().toUpperCase(Locale.ROOT);
		if (!value.equals("ACTIVE") && !value.equals("DISABLED")) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status");
		}
		return value;
	}

	/** See {@link PeopleSearch#plan()}; blank = any plan, anything else is a 400. */
	private static final Set<String> PLANS = Set.of("PRO", "MAX", "PRO_TIER", "LIFETIME", "NOTEBOOK", "FREE", "PAID",
			"GIFTED");

	/** PAID, GIFTED or EARNED; blank = any source, anything else is a 400. */
	private static final Set<String> SOURCES = Set.of("PAID", "GIFTED", "EARNED");

	private static String source(String source) {
		if (source == null || source.isBlank()) {
			return null;
		}
		String value = source.strip().toUpperCase(Locale.ROOT);
		if (!SOURCES.contains(value)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid source");
		}
		return value;
	}

	private static String plan(String plan) {
		if (plan == null || plan.isBlank()) {
			return null;
		}
		String value = plan.strip().toUpperCase(Locale.ROOT);
		if (!PLANS.contains(value)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid plan");
		}
		return value;
	}

	/** See {@link PeopleSort}; blank = default order, anything else is a 400. */
	private static PeopleSort sort(String sort) {
		if (sort == null || sort.isBlank()) {
			return null;
		}
		return PeopleSort.parse(sort)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid sort"));
	}

	/** yes or no; blank = both, anything else is a 400. */
	private static Boolean consent(String consent) {
		if (consent == null || consent.isBlank()) {
			return null;
		}
		return switch (consent.strip().toLowerCase(Locale.ROOT)) {
			case "yes" -> true;
			case "no" -> false;
			default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid consent");
		};
	}

	private static Long afterId(String cursor) {
		if (cursor == null || cursor.isBlank()) {
			return null;
		}
		try {
			return Long.parseLong(cursor.strip());
		}
		catch (NumberFormatException bad) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid cursor");
		}
	}

	record PeopleResponse(List<Person> items, String next, long total, PeopleCounts counts) {
	}

}
