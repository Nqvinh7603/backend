package com.vinhnq.api.bugreport.domain;

/** Admin list filters; null = any. {@code query}: message, email or page contains (case-insensitive). */
public record BugReportFilter(BugReportStatus status, BugReportKind kind, String query) {

}
