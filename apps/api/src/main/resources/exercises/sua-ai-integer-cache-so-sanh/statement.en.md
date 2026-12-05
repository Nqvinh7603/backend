A wallet app lets customers compare reward points between two wallets; points can reach 1 billion.

**Task**

Process the point commands and answer correctly whether two wallets hold the same points.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: one command per line.
- `set W n`: set wallet `W` to `n` points.
- `add W n`: add `n` points to wallet `W` (a new wallet starts at 0).
- `same A B`: print `YES` if both wallets exist and hold the same points, otherwise `NO`.

**Constraints**

- Points are integers, possibly negative, |points| ≤ 10^9.
