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
import org.springframework.stereotype.Service;

@Service
public class InvoiceExportService {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final InvoiceRepository invoiceRepository;
    private final FxRateClient fxRateClient;

    public InvoiceExportService(InvoiceRepository invoiceRepository, FxRateClient fxRateClient) {
        this.invoiceRepository = invoiceRepository;
        this.fxRateClient = fxRateClient;
    }

    /** All invoices issued in the month, ordered by invoice number, with amounts converted to VND. */
    public List<ExportRow> exportMonth(YearMonth month) {
        Date from = Date.from(month.atDay(1).atStartOfDay(ZONE).toInstant());
        Date to = Date.from(month.plusMonths(1).atDay(1).atStartOfDay(ZONE).toInstant());
        List<Invoice> invoices = invoiceRepository.findIssuedBetween(from, to);
        List<ExportRow> rows = new ArrayList<>();
        for (Invoice invoice : invoices) {
            rows.add(toRow(invoice));
        }
        return rows;
    }

    private ExportRow toRow(Invoice invoice) {
        SimpleDateFormat dateFormat = new SimpleDateFormat("dd/MM/yyyy");
        dateFormat.setTimeZone(TimeZone.getTimeZone(ZONE));
        BigDecimal rate = fxRateClient.rateToVnd(invoice.getCurrency(), invoice.getIssuedAt());
        BigDecimal amountVnd = invoice.getAmount().multiply(rate).setScale(0, RoundingMode.HALF_UP);
        return new ExportRow(invoice.getNumber(), dateFormat.format(invoice.getIssuedAt()),
                invoice.getCurrency(), invoice.getAmount(), amountVnd);
    }
}
