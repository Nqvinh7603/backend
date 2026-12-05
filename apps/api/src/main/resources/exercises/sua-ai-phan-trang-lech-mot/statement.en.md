An API returns lists page by page, with tables of up to 2 billion records.

**Task**

Compute the page count and the record range of the requested page.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: each line is `total size page`: the number of records, records per page, the page wanted (numbered from 1, possibly out of range).
- Output: `page P/N items A-B` (records A to B, numbered from 1), or `page P/N empty` when the page has no records. N is the number of pages.

**Constraints**

- 0 ≤ total ≤ 2·10^9; 1 ≤ size ≤ 1000.
