A meeting room is booked by the hour, hours 0 to 23 of the day, all free at first. Each stdin line is a command (at most 1000):

- `book H` (0 ≤ H ≤ 23): if hour H is free, book it and print `booked H`; if it is already booked, print `taken H`;
- `free`: print `free` followed by the free hours in increasing order, separated by single spaces.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
