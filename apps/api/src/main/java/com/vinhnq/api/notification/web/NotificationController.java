package com.vinhnq.api.notification.web;

import com.vinhnq.api.notification.application.NotificationService;
import com.vinhnq.api.notification.domain.Category;
import com.vinhnq.api.notification.domain.Notification;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Notifications", description = "The signed-in member's bell: list, read, delete, and what to be told about")
@RequestMapping("/api/me/notifications")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class NotificationController {

	private final NotificationService notifications;

	record Item(long id, String category, String kind, String title, String body, String href, Instant createdAt,
			boolean read) {

		static Item of(Notification n) {
			return new Item(n.id(), n.category().key(), n.kind(), n.title(), n.body(), n.href(), n.createdAt(), n.read());
		}

	}

	/** {@code unread} stops at 100. */
	record Listing(List<Item> items, Long next, int unread) {
	}

	record Unread(int unread) {
	}

	record Setting(String category, boolean on) {
	}

	record SettingChange(Boolean on) {
	}

	@Operation(summary = "Newest first, 20 a page; before = the previous page's next")
	@GetMapping
	Listing list(@AuthenticationPrincipal SessionUser user, @RequestParam(required = false) Long before,
			@RequestParam(defaultValue = "false") boolean unread) {
		NotificationService.Listing page = notifications.list(user.id(), before, unread);
		return new Listing(page.items().stream().map(Item::of).toList(), page.next(), page.unread());
	}

	@Operation(summary = "Number of unread notifications (stops at 100)")
	@GetMapping("/unread")
	Unread unread(@AuthenticationPrincipal SessionUser user) {
		return new Unread(notifications.unread(user.id()));
	}

	@Operation(summary = "Marks one as read")
	@PostMapping("/{id}/read")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void read(@AuthenticationPrincipal SessionUser user, @PathVariable long id) {
		notifications.markRead(user.id(), id);
	}

	@Operation(summary = "Marks everything up to and including this id as read")
	@PostMapping("/read")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void readAll(@AuthenticationPrincipal SessionUser user, @RequestParam long upTo) {
		notifications.markAllRead(user.id(), upTo);
	}

	@Operation(summary = "Deletes one")
	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser user, @PathVariable long id) {
		notifications.delete(user.id(), id);
	}

	@Operation(summary = "What the member can switch off, and whether it is on")
	@GetMapping("/settings")
	List<Setting> settings(@AuthenticationPrincipal SessionUser user) {
		Set<Category> muted = notifications.muted(user.id());
		return Arrays.stream(Category.values())
			.filter(Category::canMute)
			.map(category -> new Setting(category.key(), !muted.contains(category)))
			.toList();
	}

	@Operation(summary = "Switches a category on or off")
	@PutMapping("/settings/{category}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void set(@AuthenticationPrincipal SessionUser user, @PathVariable String category, @RequestBody SettingChange change) {
		Category found = Arrays.stream(Category.values())
			.filter(c -> c.key().equals(category))
			.findFirst()
			.orElseThrow(() -> new InvalidInputException("Unknown category"));
		if (change.on() == null) {
			throw new InvalidInputException("on is required");
		}
		notifications.setMuted(user.id(), found, !change.on());
	}

}
