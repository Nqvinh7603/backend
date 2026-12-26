Ten teams book maintenance windows on the same day. The status page needs a short list and the total minutes of downtime.

**Task**

Write `merge(windows)`: merge the windows that overlap or touch, and return the list in ascending order of start time.

**Input / Output**

- Input: each line is a window `HH:MM HH:MM` (start, end), in booking order, not in time order.
- Output: one line `HH:MM HH:MM` per merged window, then a last line `total M`, where M is the total in minutes.
- Windows that only **touch** are merged too: `01:00 02:00` and `02:00 03:00` become `01:00 03:00`.
- With no window at all, print only `total 0`.

**Constraints**

- At most 1,000 windows, possibly none; 00:00 ≤ start < end ≤ 24:00.
