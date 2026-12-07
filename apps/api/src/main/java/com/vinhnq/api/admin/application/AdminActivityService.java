package com.vinhnq.api.admin.application;

import com.vinhnq.api.admin.domain.ActivityDay;
import com.vinhnq.api.admin.persistence.ActivityRepository;
import com.vinhnq.api.shared.domain.PageResult;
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

	/** Totals come with every page: their member count is the pager's total, so both use the same rows. */
	@Transactional(readOnly = true)
	public ActivityDay.Page day(LocalDate day, int page, int size) {
		Instant from = day.atStartOfDay(ZONE).toInstant();
		Instant to = day.plusDays(1).atStartOfDay(ZONE).toInstant();
		List<ActivityDay.Row> rows = activity.page(day, from, to, PageResult.offset(page, size), size);
		ActivityDay.Kpis kpis = activity.kpis(day, from, to);
		return new ActivityDay.Page(day, from, to, kpis, List.copyOf(rows), page, size, kpis.activeMembers());
	}

}
