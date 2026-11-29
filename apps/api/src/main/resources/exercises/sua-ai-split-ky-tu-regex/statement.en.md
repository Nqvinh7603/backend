Each bank sends statement files with its own delimiter. The first stdin line is the delimiter: exactly one character, not a letter, digit or space. Each following line is `account<delimiter>amount`, the amount an integer (may be negative, absolute value ≤ 10^12). At most 1000 lines.

Print the total of every account, one `account total` per line, in alphabetical order of account.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
