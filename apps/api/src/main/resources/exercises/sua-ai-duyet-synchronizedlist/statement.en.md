An audit log records thousands of events an hour and is exported to a file while other threads keep recording.

**Task**

`AuditLog` records events and exports them to a `Sink`. An export must not break while a thread is recording; it contains exactly the events present when the export started.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format. Only `AuditLog` needs fixing; keep the harness (`Sink`, `exportDuring`, `main`) as it is.

**Input / Output**

- Input: one command per line.
- `record E`: record event E.
- `export`: print `export e1 e2 …` (events in recording order).
- `export-during E1 E2 …`: one thread exports while another records E1, E2, … (the writer starts once the first event is in the `Sink`). Print like `export`, or `export failed: EXCEPTION_CLASS_NAME` if the export fails.
- `size`: print `size N`, the number of recorded events.

**Constraints**

- At most 100 commands; `export-during` only runs when the log has at least one event.
