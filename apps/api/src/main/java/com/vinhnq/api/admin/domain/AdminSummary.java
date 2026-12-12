package com.vinhnq.api.admin.domain;

/**
 * What one admin sees on the overview and in the section badges; {@code null} means "not yours to see".
 * Action counts: payment orders marked paid, pending Pro requests, reported comments, open alerts, pending
 * contributions, feedback / bug reports still New. Key numbers: users (total, new in 7 days), live Pro members, revenue confirmed this month (VND,
 * Asia/Ho_Chi_Minh calendar month), accounts online now (heartbeat in the last 2 minutes, staff included).
 */
public record AdminSummary(Long paymentsClaimed, Long proRequestsPending, Long commentsReported, Long alertsOpen,
		Long contributionsPending, Long usersTotal, Long usersNew7d, Long proActive, Long revenueMonthVnd, Long usersOnline,
		Long bugReportsNew) {
}
