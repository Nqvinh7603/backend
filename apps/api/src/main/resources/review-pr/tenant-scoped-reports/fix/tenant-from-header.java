@GetMapping("/revenue")
@PreAuthorize("hasRole('FINANCE')")
public RevenueSummary revenue(@AuthenticationPrincipal TenantUser user, @RequestParam YearMonth month) {
    if (month.isAfter(ReportService.currentMonth())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Month is in the future");
    }
    // The tenant comes from the verified token, never from something the client can edit.
    return reportService.revenueSummary(user.tenantId(), month);
}
