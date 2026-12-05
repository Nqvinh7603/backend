package com.vinhnq.api.admin.web;

import com.vinhnq.api.admin.application.AdminPeopleService;
import com.vinhnq.api.admin.domain.PeopleCounts;
import com.vinhnq.api.admin.domain.PeopleFilter;
import com.vinhnq.api.admin.domain.PeopleQuery;
import com.vinhnq.api.admin.domain.PeopleQuery.PeopleSearch;
import com.vinhnq.api.admin.domain.PeoplePage;
import com.vinhnq.api.admin.domain.Person;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.Locale;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Tag(name = "Admin: people", description = "Users joined with role, Pro, newsletter opt-in and signup source")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminPeopleController {

	private final AdminPeopleService people;

	/**
	 * Newest account first. Follow {@code next} (keyset) for the following page, or pass {@code offset} to jump to a
	 * numbered page, as GET /api/admin/content does. {@code filter}: all (default), pro, newsletter, admins.
	 * {@code role} (role key) and {@code status} narrow every tab. {@code total} is the row count of the current
	 * filter; {@code counts} has every tab for the same search.
	 */
	@GetMapping("/api/admin/people")
	@PreAuthorize("hasAuthority('PERM_users.read')")
	PeopleResponse list(@RequestParam(required = false) String query, @RequestParam(required = false) String filter,
			@RequestParam(required = false) String role, @RequestParam(required = false) String status,
			@RequestParam(required = false) String cursor, @RequestParam(defaultValue = "0") @Min(0) int offset,
			@RequestParam(defaultValue = "200") @Min(1) @Max(1000) int size) {
		PeoplePage page = people.page(new PeopleQuery(new PeopleSearch(query, roleKey(role),
				status(status)), PeopleFilter.parse(filter), afterId(cursor), offset, size));
		return new PeopleResponse(page.items(), page.nextAfterId() == null ? null : page.nextAfterId().toString(),
				page.total(), page.counts());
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
