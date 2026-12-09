**Request changes.** The speed-up is real on a laptop, but the export can now silently drop rows and print wrong dates, which is worse than slow for an accounting file.

**Blocking**
- `InvoiceExportService.java:45-47`: `forEach` on a parallel stream adds to a plain `ArrayList`; concurrent `add` loses rows and breaks the invoice-number order. Use `map(this::toRow).toList()`.
- `InvoiceExportService.java:22` and `:55`: one `SimpleDateFormat` is now shared by the parallel threads; its internal `Calendar` gets overwritten and invoices get other invoices' dates. Use `DateTimeFormatter`.

**Should fix**
- `InvoiceExportService.java:46`: blocking 40 ms HTTP calls on the JVM-wide common pool; on a 2-vCPU pod that is about 2 calls at a time, and it starves every other common-pool user. Use a dedicated executor and fetch one rate per currency and day.

**What's good**
- `ExportRow.toCsvLine()` states why no CSV escaping is needed, and the fields really cannot contain commas.
- The CSV endpoint is role-protected and sets a proper `Content-Disposition` filename.

**Tests to add**
- Export 5,000 generated invoices with a stubbed FX client and assert the row count, the order by invoice number and each row's date against its invoice.
- Run the same assertion 20 times in a loop, since races show up only some of the time.
