A bank merges two wallet transactions into one transfer. During reconciliation you have to find the two originals among 20,000 transactions.

**Task**

Write `findPair(amounts, target)`: find two **different** transactions whose sum is exactly `target`. Return the two indexes (from 0) in ascending order, or `null` if there is no pair.

**Input / Output**

- Input: the first line is N and Q. The second line has N amounts. Then Q lines, one `target` each.
- Output: for each `target`, one line `I J` (printed counting from 1, I < J), or `none`.
- If several pairs match, take the one with the smallest J; if there are still several, the smallest I.

**Constraints**

- 1 ≤ N ≤ 20,000; 1 ≤ Q ≤ 30; 1 ≤ amount ≤ 10^12.
- 30 searches over 20,000 transactions must finish within 2 seconds.
