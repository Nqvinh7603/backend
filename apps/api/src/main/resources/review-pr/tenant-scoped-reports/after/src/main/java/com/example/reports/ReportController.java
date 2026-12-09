package com.example.reports;

import java.time.YearMonth;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping("/invoices")
    public List<InvoiceView> invoices(@AuthenticationPrincipal TenantUser user, @RequestParam YearMonth month) {
        return reportService.invoices(user.tenantId(), month);
    }

    /** Monthly revenue dashboard. The web app already sends the current tenant in X-Tenant-Id. */
    @GetMapping("/revenue")
    @PreAuthorize("hasRole('FINANCE')")
    public RevenueSummary revenue(@RequestHeader("X-Tenant-Id") long tenantId, //#tenant-from-header
            @RequestParam YearMonth month) {
        if (month.isAfter(ReportService.currentMonth())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Month is in the future");
        }
        return reportService.revenueSummary(tenantId, month);
    }
}
