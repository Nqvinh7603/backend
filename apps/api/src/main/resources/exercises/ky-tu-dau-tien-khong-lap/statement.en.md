A label printer highlights one character of each order code: the first one that appears exactly once in the code.

**Task**

Write `firstUnique(code)`: return the position (counting from 0) of the first non-repeating character, or `-1` if there is none. Reading and printing are already there.

**Input / Output**

- Input: the first line is N, the number of codes. Then N lines, one code each; a code may be an empty line.
- Output: for each code, one line `CHARACTER POSITION` (the printed position counts from 1), or `none`.
- Upper and lower case are different characters: `a` is not `A`.

**Constraints**

- 1 ≤ N ≤ 100; each code has at most 10,000 printable ASCII characters and no spaces.
