Before saving a config template, the admin portal checks its brackets and points at the mistake so the user can fix it.

**Task**

Write `check(line)`: check that the three kinds of brackets `()`, `[]`, `{}` are closed in the right pairs and the right order. Ignore every other character.

**Input / Output**

- Input: the first line is N. Then N lines, one template each; a template may be an empty line.
- Output: one line per template. If it is correct, print `ok`; an empty line is `ok` too.
- `unexpected P`: P is the position of the first closing bracket that does not match the most recent bracket still open, or that has no open bracket at all.
- `unclosed P`: the line ends with brackets still open; P is the position of the **last** opening bracket still waiting.
- Positions count from 1. Brackets inside quotes count like any other.

**Constraints**

- 1 ≤ N ≤ 200; each template has at most 20,000 ASCII characters.
