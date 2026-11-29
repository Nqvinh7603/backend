`AuditLog` records audit events and exports them to a `Sink` (a file, an archive). Each stdin line is a command (at most 100):

- `record E`: record event E;
- `export`: export the log, print `export e1 e2 …` (events in recording order);
- `export-during E1 E2 …`: one thread exports while another records E1, E2, …; the writer starts once the exporter has written the first event to the `Sink`. Print the export like the `export` command, or `export failed: EXCEPTION_CLASS_NAME` if the export fails;
- `size`: print `size N`, the number of recorded events.

An `export-during` command only runs when the log already has at least one event. An export must not break while a thread is recording; it contains exactly the events present when the export started.

An AI wrote the code below. The examples pass, but some hidden tests fail. Only `AuditLog` needs fixing; keep the harness (`Sink`, `exportDuring`, `main`) as it is.
