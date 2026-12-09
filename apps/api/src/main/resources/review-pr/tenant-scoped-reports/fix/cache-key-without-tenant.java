// The key must contain everything the result depends on: tenant and month.
@Cacheable(cacheNames = "revenue-summary", key = "#tenantId + ':' + #month",
        condition = "#month.isBefore(T(com.example.reports.ReportService).currentMonth())")
@Transactional(readOnly = true)
public RevenueSummary revenueSummary(long tenantId, YearMonth month) {
    // ...
}
