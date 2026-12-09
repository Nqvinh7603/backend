# One SimpleDateFormat shared by all threads

`SimpleDateFormat` keeps a mutable `Calendar` inside: `format` first sets that calendar to the date, then reads the fields back. Before this PR each row had its own instance; now the parallel threads share one, so thread A sets the calendar to 03/11, thread B sets it to 28/11 before A reads, and A's invoice is printed with B's date or a mix of both. Accounting books invoices in the wrong day or month, with no error. `final` only fixes the reference, not the object's state.

Fix: use `java.time`. `DateTimeFormatter` is immutable and safe as a constant: `DateTimeFormatter.ofPattern("dd/MM/yyyy").withZone(ZONE)` and `DATE_FORMAT.format(invoice.getIssuedAt().toInstant())`.
