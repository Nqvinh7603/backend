A meeting room is booked by the hour, 24 slots from 0 to 23, all free at first.

**Task**

Book hours and list the free ones.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: one command per line.
- `book H`: if hour H is free, book it and print `booked H`; if already booked, print `taken H`.
- `free`: print `free` followed by the free hours, ascending, separated by single spaces.

**Constraints**

- At most 1000 commands; 0 ≤ H ≤ 23.
