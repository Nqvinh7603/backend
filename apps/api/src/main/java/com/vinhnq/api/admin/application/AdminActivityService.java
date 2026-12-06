package com.vinhnq.api.admin.application;

import com.vinhnq.api.admin.domain.ActivityDay;
import com.vinhnq.api.admin.persistence.ActivityRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Admin "Hoạt động": one Vietnam day of member activity, totals plus one row per active member. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AdminActivityService {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private final ActivityRepository activity;

	private final Clock clock;

	public LocalDate today() {
		return LocalDate.ofInstant(clock.instant(), ZONE);
	}

	/** Totals come with the first page only ({@code after} null); later pages carry rows. */
	@Transactional(readOnly = true)
	public ActivityDay.Page day(LocalDate day, ActivityDay.Cursor after, int size) {
		Instant from = day.atStartOfDay(ZONE).toInstant();
		Instant to = day.plusDays(1).atStartOfDay(ZONE).toInstant();
		List<ActivityDay.Row> rows = activity.page(day, from, to, after, size + 1);
		boolean hasMore = rows.size() > size;
		List<ActivityDay.Row> items = hasMore ? rows.subList(0, size) : rows;
		String next = hasMore ? items.getLast().score() + ":" + items.getLast().id() : null;
		ActivityDay.Kpis kpis = after == null ? activity.kpis(day, from, to) : null;
		return new ActivityDay.Page(day, from, to, kpis, List.copyOf(items), next);
	}

}
