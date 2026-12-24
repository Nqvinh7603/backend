package com.example.export;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.PrintWriter;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/exports")
public class InvoiceExportController {

    private final InvoiceExportService exportService;

    public InvoiceExportController(InvoiceExportService exportService) {
        this.exportService = exportService;
    }

    /** CSV for the accounting system import: one line per invoice plus a VND total. */
    @GetMapping("/invoices")
    @PreAuthorize("hasRole('ACCOUNTANT')")
    public void exportInvoices(@RequestParam YearMonth month, HttpServletResponse response) throws IOException {
        List<ExportRow> rows = exportService.exportMonth(month);
        BigDecimal totalVnd = rows.stream()
                .map(ExportRow::amountVnd)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        response.setContentType("text/csv;charset=UTF-8");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, //#ok-2
                ContentDisposition.attachment().filename("invoices-" + month + ".csv").build().toString()); //#ok-2
        PrintWriter writer = response.getWriter(); //#ok-3
        writer.write(ExportRow.CSV_HEADER + "\n");
        for (ExportRow row : rows) {
            writer.write(row.toCsvLine() + "\n");
        }
        writer.write("TOTAL,,,," + totalVnd.toPlainString() + "\n");
    }
}
