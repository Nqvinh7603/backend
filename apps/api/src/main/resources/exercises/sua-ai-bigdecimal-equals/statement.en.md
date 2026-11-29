Each stdin line is an invoice `invoiceId due paid`: the amount due and the amount paid, as decimals (for example `250000`, `99.90`). The two sides write numbers differently, so the same amount may come with a different number of decimal places.

For each invoice print `invoiceId MATCH` when paid in full, `invoiceId UNDERPAID <missing>` when short, `invoiceId OVERPAID <excess>` when over (amounts with 2 decimal places). The last line is `matched <matching invoices>/<total invoices>`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
