An app loads 50 orders per scroll. New orders keep arriving, so the API uses a cursor instead of page numbers.

**Task**

Write `page(orders, cursor, size)`: return at most `size` orders that come **after** the cursor, and the cursor of the next page (or `null` when there is nothing left). Reading and printing are already there.

**Input / Output**

- Input: the first line is N and SIZE. The next N lines are orders `CREATED_AT ID`, already sorted by CREATED_AT descending, then ID descending on ties. The remaining lines are commands.
- `first`: the first page (`cursor` is `null`). `after T I`: the orders that come after position `(T, I)` in that order.
- The order a cursor points at may have been deleted: continue from that same position anyway.
- Output: one line per command with the IDs of the page, or `empty` if the page is empty, then ` | next T I`, where `(T, I)` is the last order of the page, or ` | end` when no order comes after the page.

**Constraints**

- 0 ≤ N ≤ 3,000; 1 ≤ SIZE ≤ 100; at most 100 commands; IDs are unique; 0 ≤ CREATED_AT, ID ≤ 10^13.
