A delivery queue is a singly linked list. When the truck turns back, the stops from position M to N must be visited in the opposite order.

**Task**

Write `reverse(head, m, n)`: reverse the part from node `m` to node `n` (counting from 1, both included) and return the new head. Relink `next` on the existing nodes; do not create new nodes and do not change `id`.

**Input / Output**

- Input: the first line has the stop codes. Each following line is a command `M N`, applied to the result of the previous one.
- Output: after each command, one line with the current list, separated by spaces.
- If the list turns into a loop, `cycle` is printed; if nodes are lost, added or replaced by new ones, `broken` is printed. Either one stops the run.

**Constraints**

- 1 to 5,000 stops; 1 ≤ M ≤ N ≤ number of stops; at most 20 commands.
