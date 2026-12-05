The system emails payment reminders for about 1000 invoices; some customers have been deleted from the list.

**Task**

Print the customer name of each invoice, or `deleted` when the customer is gone.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: `customer ID NAME` lines, then `invoice INV ID` lines (invoice `INV` of customer `ID`).
- Output: for each invoice, in input order, `INV NAME`, or `INV deleted` if the customer is not in the list.

**Constraints**

- At most 1000 lines; all `customer` lines come before the `invoice` lines.
