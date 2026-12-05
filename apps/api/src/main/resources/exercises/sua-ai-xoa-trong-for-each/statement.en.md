A wallet temporarily holds up to 10,000 amounts (holds), each with an expiry `expiresAt` (seconds).

**Task**

Release (remove from the list) every expired hold, i.e. `expiresAt <= now`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is the current time `now`; each next line is a hold `id expiresAt`, in creation order.
- Output: `released <number of released holds>`, then the ids of the remaining holds, one per line, in their original order.

**Constraints**

- At most 10,000 holds.
