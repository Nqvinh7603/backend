A revenue report groups up to 1000 orders by customer; a customer can have many orders.

**Task**

Compute the order total of each customer.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is an order `ORDER_ID CUSTOMER AMOUNT`.
- Output: one `CUSTOMER TOTAL` line per customer, in alphabetical order of customer.

**Constraints**

- At most 1000 lines; AMOUNT is an integer, 1 ≤ AMOUNT ≤ 10^9.
