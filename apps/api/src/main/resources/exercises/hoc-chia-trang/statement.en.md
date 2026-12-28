The expense tracker has 45 expenses and shows 20 per page. The screen needs to know how many rows to skip, how many pages there are, and which rows it is showing.

**Task**

From `total`, `page` and `size`, work out four variables:

- `offset`: how many rows to skip before this page.
- `pages`: the total number of pages.
- `first`, `last`: the first and last row of the page, counting from 1. When the page has no rows, `first` must be greater than `last`.

**Input / Output**

- Input: three lines: the total number of rows, the page number (the first page is **0**), and the page size.
- Output: three lines as in the examples: `Bỏ qua` (skipped rows), `Số trang` (number of pages), `Dòng` (rows shown, or `không có` for none). Reading and printing are already there.

**Constraints**

- Total from 0 to 1,000,000; page from 0 to 10,000; page size from 1 to 100.
