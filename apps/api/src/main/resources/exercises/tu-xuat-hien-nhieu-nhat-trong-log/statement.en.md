After a night with 1,000 lines of error log, you want to know which words repeat most, to guess the cause.

**Task**

Write `topWords(lines, k)`: count the words and return the K most frequent ones.

**Input / Output**

- Input: the first line is K. The rest is the log.
- A **word** is the longest run of letters `a–z`, `A–Z` and digits. Every other character, including `_` and `-`, is a separator: `pool-1` is two words.
- Case does not matter; print in lower case.
- Output: one line `WORD COUNT` per word, most frequent first; equal counts go in increasing string order.
- With fewer than K different words, print them all. With no word at all, print `empty`.

**Constraints**

- 1 ≤ K ≤ 100; at most 1,000 lines of at most 300 ASCII characters; lines may be empty.
