Accounting reconciles 2,000 invoices a day; the two sides write the same amount with different decimal places (`100` and `100.00`).

**Task**

Compare the amount due with the amount paid for each invoice.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is `invoiceId due paid`, two decimal amounts (e.g. `250000`, `99.90`).
- Output: `invoiceId MATCH` when paid in full, `invoiceId UNDERPAID <missing>` when short, `invoiceId OVERPAID <excess>` when over; amounts with 2 decimals.
- Last line: `matched <matching invoices>/<total invoices>`.

**Constraints**

- Amounts are non-negative; the same amount may come with a different number of decimal places.
