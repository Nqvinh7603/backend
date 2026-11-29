The system emails payment reminders for invoices. Stdin has lines:

- `customer ID NAME`: a customer (all `customer` lines come before the `invoice` lines);
- `invoice INV ID`: invoice `INV` of customer `ID`.

For each invoice, in input order, print `INV NAME`. The customer may have been deleted from the list: then print `INV deleted`. At most 1000 lines.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
