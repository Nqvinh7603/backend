An online shop has 15 orders today, and the owner wants three lists: paid orders, large orders, and every order from cheapest to most expensive.

**Task**

The filter method `keep` and the printing are already there. Change only the three lambdas: `isPaid`, `isBig` and `byTotal`.

**Input / Output**

- Input: the first line is the number of orders. Each order takes three lines: code, total, status (`PAID` or `NEW`).
- Output: three lines of order codes separated by spaces: `Đã trả` (paid), `Đơn lớn` (large) and `Rẻ trước` (cheapest first). An empty list prints `không có` (none).
- `isPaid`: the status is `PAID`.
- `isBig`: the total is 500000 or more.
- `byTotal`: the smaller total comes first. Equal totals keep the order of entry.

**Constraints**

- 1 to 50 orders; totals from 0 to 100,000,000; order codes contain no spaces.
