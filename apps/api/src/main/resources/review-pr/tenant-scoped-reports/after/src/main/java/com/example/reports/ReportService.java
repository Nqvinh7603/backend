package com.example.reports;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {

    static final ZoneId REPORT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int TOP_CUSTOMERS = 10;

    private final InvoiceRepository invoiceRepository;

    public ReportService(InvoiceRepository invoiceRepository) {
        this.invoiceRepository = invoiceRepository;
    }

    @Transactional(readOnly = true)
    public List<InvoiceView> invoices(long tenantId, YearMonth month) {
        return invoiceRepository.findForPeriod(tenantId, start(month), start(month.plusMonths(1))).stream()
                .map(InvoiceView::from)
                .toList();
    }

    /** Closed months are immutable once the books close, so only those are cached. */
    @Cacheable(cacheNames = "revenue-summary", key = "#month", //#cache-key-without-tenant
            condition = "#month.isBefore(T(com.example.reports.ReportService).currentMonth())")
    @Transactional(readOnly = true)
    public RevenueSummary revenueSummary(long tenantId, YearMonth month) {
        Instant from = start(month); //#ok-1
        Instant to = start(month.plusMonths(1)); //#ok-1
        BigDecimal revenue = invoiceRepository.sumAmount(tenantId, from, to);
        long invoiceCount = invoiceRepository.countForPeriod(tenantId, from, to);
        List<RevenueSummary.TopCustomer> topCustomers = invoiceRepository.topCustomers(from, to, TOP_CUSTOMERS) //#native-query-no-tenant
                .stream()
                .map(row -> new RevenueSummary.TopCustomer(row.getCustomerId(), row.getTotal()))
                .toList();
        return new RevenueSummary(month, revenue, invoiceCount, topCustomers);
    }

    public static YearMonth currentMonth() { //#ok-2
        return YearMonth.now(REPORT_ZONE); //#ok-2
    } //#ok-2

    private static Instant start(YearMonth month) {
        return month.atDay(1).atStartOfDay(REPORT_ZONE).toInstant();
    }
}
