A checkout page totals carts of up to 100 items, priced in USD, and must match to the cent.

**Task**

Compute the exact cart total.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is one item `PRICE QTY`; the price has exactly two decimals.
- Output: one line `total X`, X the exact total with exactly two decimals (e.g. `total 23.25`).

**Constraints**

- At most 100 lines; 0.01 ≤ PRICE ≤ 100000.00; QTY is an integer, 1 ≤ QTY ≤ 1000.
