Each stdin line is a command on the reward points of wallets (integers, possibly negative, |points| ≤ 10^9):

- `set W n`: set wallet `W` to `n` points;
- `add W n`: add `n` points to wallet `W` (a new wallet starts at 0);
- `same A B`: print `YES` if both wallets exist and hold the same points, otherwise `NO`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
