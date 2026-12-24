package com.example.export;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.SimpleDateFormat;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.TimeZone;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class InvoiceExportService {

    private static final Logger log = LoggerFactory.getLogger(InvoiceExportService.class);
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    // Created once instead of once per row.
    private static final SimpleDateFormat DATE_FORMAT = new SimpleDateFormat("dd/MM/yyyy"); //#shared-date-format

    static {
        DATE_FORMAT.setTimeZone(TimeZone.getTimeZone(ZONE));
    }

    private final InvoiceRepository invoiceRepository;
    private final FxRateClient fxRateClient;

    public InvoiceExportService(InvoiceRepository invoiceRepository, FxRateClient fxRateClient) {
        this.invoiceRepository = invoiceRepository;
        this.fxRateClient = fxRateClient;
    }

    /**
     * All invoices issued in the month, ordered by invoice number, with amounts converted to VND.
     * Rows are built in parallel because each one waits on an FX lookup.
     */
    public List<ExportRow> exportMonth(YearMonth month) { //#ok-1
        Date from = Date.from(month.atDay(1).atStartOfDay(ZONE).toInstant());
        Date to = Date.from(month.plusMonths(1).atDay(1).atStartOfDay(ZONE).toInstant());
        List<Invoice> invoices = invoiceRepository.findIssuedBetween(from, to);
        long started = System.nanoTime();
        List<ExportRow> rows = new ArrayList<>(invoices.size()); //#unsafe-arraylist-add
        invoices.parallelStream() //#blocking-calls-common-pool
                .forEach(invoice -> rows.add(toRow(invoice))); //#unsafe-arraylist-add
        log.info("Built {} export rows for {} in {} ms", rows.size(), month, (System.nanoTime() - started) / 1_000_000);
        return rows;
    }

    private ExportRow toRow(Invoice invoice) {
        BigDecimal rate = fxRateClient.rateToVnd(invoice.getCurrency(), invoice.getIssuedAt());
        BigDecimal amountVnd = invoice.getAmount().multiply(rate).setScale(0, RoundingMode.HALF_UP);
        return new ExportRow(invoice.getNumber(), DATE_FORMAT.format(invoice.getIssuedAt()), //#shared-date-format
                invoice.getCurrency(), invoice.getAmount(), amountVnd);
    }
}
