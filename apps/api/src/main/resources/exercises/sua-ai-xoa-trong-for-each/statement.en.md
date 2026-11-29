A wallet temporarily holds some amounts (holds), each with an expiry `expiresAt` (seconds). The first stdin line is the current time `now`; each following line is a hold `id expiresAt` in creation order. A hold with `expiresAt <= now` has expired and must be released (removed from the list).

Print `released <number of released holds>`, then the ids of the remaining holds, one per line, in their original order.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

Limits: at most 10,000 holds.
