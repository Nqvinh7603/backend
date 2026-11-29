An API returns lists page by page. Each stdin line is a request `total size page`: the number of records (0 ≤ total ≤ 2·10^9), records per page (1 ≤ size ≤ 1000) and the page wanted (numbered from 1, possibly out of range).

For each request print `page P/N items A-B` (records A to B, numbered from 1), or `page P/N empty` when the page has no records. N is the number of pages.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
