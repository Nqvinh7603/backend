package com.vinhnq.api.admin.domain;

import java.util.Set;

/**
 * Every number of the admin overview, read in one go and shared by all admins for a few seconds.
 * {@link #visibleTo(Set)} keeps only the numbers the caller's permissions may see.
 */
public record SummaryCounts(long paymentsClaimed, long proRequestsPending, long commentsReported, long alertsOpen,
		long contributionsPending, long usersTotal, long usersNew7d, long proActive, long revenueMonthVnd, long usersOnline,
		long bugReportsNew) {

	/** @param permissions permission keys without the {@code PERM_} prefix */
	public AdminSummary visibleTo(Set<String> permissions) {
		boolean pro = permissions.contains("orders.view") || permissions.contains("members.approve");
		boolean users = permissions.contains("users.read");
		return new AdminSummary(pro ? paymentsClaimed : null, pro ? proRequestsPending : null,
				permissions.contains("comments.moderate") ? commentsReported : null, pro ? alertsOpen : null,
				permissions.contains("contributions.review") ? contributionsPending : null, users ? usersTotal : null,
				users ? usersNew7d : null, pro ? proActive : null, pro ? revenueMonthVnd : null,
				users ? usersOnline : null,
				permissions.contains("contributions.review") ? bugReportsNew : null);
	}

}
