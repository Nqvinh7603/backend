Spring keeps a table of patterns such as `/api/expenses/{id}`. For every request it finds the pattern that matches the path, then takes the value of `id` and gives it to your method.

**Task**

Write the method `match(pattern, path)`. If the path matches the pattern, return the name and the value of the variable; if not, return `404`.

**Input / Output**

- Input: the first line is the pattern, with exactly one variable in `{ }`. Each line after it is a path, until the input ends.
- Output: one line per path, `id = 7` or `404`.
- A match means: the same number of parts between the `/` signs, fixed parts that are identical (upper and lower case matter), and any value at all for the variable.

**Constraints**

- 1 to 20 paths; each path starts with `/`, does not end with `/` and has no empty parts.
