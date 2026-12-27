The computer keeps a secret number from 1 to 100, and the player has at most 7 turns. In this version the secret number is typed on the first line, so that the judge knows the right answer.

**Task**

For each guess, print one line. The messages are in Vietnamese; copy them exactly from the table:

| Case | Print |
| --- | --- |
| Below 1 or above 100 (not a turn) | `Chỉ đoán từ 1 đến 100` |
| Below the secret number: too low | `Thấp quá` |
| Above the secret number: too high | `Cao quá` |
| Correct on turn K, then stop | `Đúng rồi, K lượt` |

After 7 wrong turns, also print `Hết lượt, số cần tìm là X` (out of turns, the number was X) and stop. X is the secret number.

**Input / Output**

- Input: the first line is the secret number. Each line after it is one guess, and there are always enough to finish the game.
- Output: the lines described above.

**Constraints**

- The secret number is from 1 to 100; guesses are from -1,000 to 1,000.
